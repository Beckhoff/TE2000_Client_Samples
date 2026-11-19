// @ts-check
/// <reference path="../../packages/Beckhoff.TwinCAT.HMI.Framework.14.8.48/runtimes/native1.12-tchmi/TcHmi.d.ts" />
/// <reference path="../../packages/Beckhoff.TwinCAT.HMI.Controls.14.10.41/runtimes/native1.12-tchmi/TcHmiButton/TcHmiButton.d.ts" />

/**
 * One movement direction of the cylinder (left or right button).
 * @typedef {object} CylinderDirection
 * @property {{Image?: string, State?: boolean, StateColor?: string, Text?: string}} [Custom]
 * @property {TcHmi.Symbol<boolean> | null} [Symbol] Writable command symbol reference.
 */

/**
 * Structure bound to the FunctionData attribute.
 * @typedef {object} CylinderStruct
 * @property {string} [Name]
 * @property {{ManualMode?: boolean, Text1?: string, Text2?: string, Text3?: string, Text4?: string, Image?: string}} [Custom]
 * @property {{ButtonLeft?: CylinderDirection, ButtonRight?: CylinderDirection, EventLogger?: {Symbol?: TcHmi.Symbol<string> | null}}} [Symbols]
 */

/**
 * Cached template elements of one direction.
 * @typedef {object} SideElements
 * @property {JQuery} button Host element of the native button.
 * @property {JQuery} state Position feedback indicator.
 * @property {JQuery} stateLabel Text of the position feedback indicator.
 */

/** Static description of both directions; the index matches __buttons and FunctionData order. */
const SIDES = /** @type {const} */ ([
  { name: 'left', labelKey: 'Left' },
  { name: 'right', labelKey: 'Right' },
]);

/** Server symbol that lists the events of the TwinCAT HMI server. */
const EVENT_SYMBOL = 'ListEvents';

/** Domain under which the TwinCAT EventLogger publishes its events. */
const EVENT_DOMAIN = 'TcHmiEventLogger';

export class Cylinder extends TcHmi.Controls.System.TcHmiControl {
  /**
   * @param {JQuery} element
   * @param {JQuery} pcElement
   * @param {TcHmi.Controls.ControlAttributeList} attrs
   */
  constructor(element, pcElement, attrs) {
    super(element, pcElement, attrs);

    // --- Attribute state ---
    /** @type {CylinderStruct | null | undefined} */
    this.__functionData = undefined;

    // --- Child controls and their current command bindings ---
    /** @type {TcHmi.Controls.Beckhoff.TcHmiButton[]} */
    this.__buttons = [];
    /** Command symbols that were last handed to the buttons, used to detect rebinds. */
    /** @type {(TcHmi.Symbol<boolean> | null | undefined)[]} */
    this.__buttonSources = [];

    // --- Cached template elements (filled in __previnit) ---
    /** @type {JQuery | undefined} */
    this.__elementTemplateRoot = undefined;
    /** @type {Record<string, JQuery>} */
    this.__elements = {};
    /** @type {SideElements[]} */
    this.__sideElements = [];

    // --- EventLogger subscription state ---
    /** Symbol reference that provides the event source name. */
    /** @type {TcHmi.Symbol<string> | null | undefined} */
    this.__eventSource = undefined;
    /** Stops watching the source name symbol. */
    /** @type {TcHmi.DestroyFunction | undefined} */
    this.__destroyEventWatch = undefined;
    /** Source name the current subscription filters for. */
    this.__eventSourceName = '';
    /** Token of the active ListEvents subscription; replaced on every resubscribe. */
    /** @type {{id: number | null} | undefined} */
    this.__eventSubscription = undefined;
    /** Most severe active event, shown in the status bar instead of the operating status. */
    /** @type {TcHmi.Server.Events.Message | TcHmi.Server.Events.Alarm | null} */
    this.__activeEvent = null;
  }

  // ===========================================================================
  // Lifecycle
  // ===========================================================================

  /** Locates the template, caches its elements and creates the two native buttons. */
  __previnit() {
    const root = this.__element.find('.TcHmi_Controls_SystemEngineering_Framework_Cylinder-Template');
    if (root.length === 0) {
      throw new Error('Invalid Template.html');
    }
    this.__elementTemplateRoot = root;
    super.__previnit();

    // Look up static elements once instead of on every render.
    const status = root.find('.cylinder-status');
    this.__elements = {
      name: root.find('.cylinder-name'),
      image: root.find('.cylinder-image'),
      status,
      statusText: status.find('.cylinder-status-text'),
    };
    for (let index = 1; index <= 4; index++) {
      this.__elements['text' + index] = root.find('.cylinder-text' + index);
    }

    for (const side of SIDES) {
      const state = root.find('.cylinder-state-' + side.name);
      const sideElements = {
        button: root.find('.cylinder-button-' + side.name),
        state,
        stateLabel: state.find('.cylinder-state-label'),
      };
      this.__sideElements.push(sideElements);

      // Momentary native button; it stays disabled until a command and manual release exist.
      /** @type {TcHmi.Controls.Beckhoff.TcHmiButton | undefined} */
      const button = TcHmi.ControlFactory.createEx(
        'TcHmi.Controls.Beckhoff.TcHmiButton',
        this.getId() + '.Button' + side.name,
        {
          'data-tchmi-width': 100,
          'data-tchmi-width-unit': '%',
          'data-tchmi-height': 100,
          'data-tchmi-height-unit': '%',
          'data-tchmi-left': 0,
          'data-tchmi-top': 0,
          'data-tchmi-word-wrap': true,
          'data-tchmi-is-enabled': false,
          'data-tchmi-text-vertical-alignment': 'Center',
          'data-tchmi-icon-padding': {
            left: 8, right: 8, top: 4, bottom: 4,
            leftUnit: 'px', rightUnit: 'px', topUnit: 'px', bottomUnit: 'px',
          },
        },
        this,
      );
      if (!button) {
        throw new Error('Could not create Cylinder ' + side.name + ' button.');
      }
      this.__buttons.push(button);
      sideElements.button.append(button.getElement());
    }
  }

  /** Renders the initial state and follows language changes. */
  __init() {
    super.__init();
    this.__render();
    // Refresh labels and tooltips in place; language changes must not recreate command bindings.
    /** @type {TcHmi.Locale.ControlLocalization} */
    const localization = this.__localization;
    this.__destroyOnDestroy.push(localization.watch((data) => {
      if (data.error !== TcHmi.Errors.NONE || !data.reader) {
        if (data.error === TcHmi.Errors.NONE) {
          TcHmi.Log.error('Cylinder localization: Missing localization reader.');
        } else {
          Cylinder.__logError('localization', data);
        }
        return;
      }
      this.__render();
    }));
  }

  /** Re-enables operation and restarts the event subscription when shown again. */
  __attach() {
    super.__attach();
    this.__render();
    this.__startEventWatch();
  }

  /** Disables commands and stops all server traffic while not visible. */
  __detach() {
    for (const button of this.__buttons) {
      button.setIsEnabled(false);
    }
    this.__stopEventWatch();
    super.__detach();
  }

  /** Releases the subscription and the child buttons. */
  destroy() {
    if (this.__keepAlive) {
      return;
    }
    this.__stopEventWatch();
    for (const button of this.__buttons) {
      // Disabling first releases a still pressed momentary command.
      button.setIsEnabled(false);
      button.destroy();
    }
    this.__buttons = [];
    super.destroy();
  }

  // ===========================================================================
  // FunctionData attribute
  // ===========================================================================

  /**
   * Sets FunctionData. Nested symbol expressions are resolved and watched by the object resolver.
   * @param {TcHmi.AllowSymbolExpressionsAsValues<CylinderStruct> | null} valueNew
   * @param {TcHmi.AttributeSetterOptions} [options]
   */
  setFunctionData(valueNew, options) {
    const value = valueNew === null
      ? this.getAttributeDefaultValueInternal('FunctionData')
      : valueNew;
    this.__setObjectResolverValue(
      'FunctionData',
      value,
      (data) => this.__onFunctionDataResolved(data),
      valueNew === null ? null : options?.dirtyPaths,
    );
  }

  getFunctionData() {
    return this.__functionData;
  }

  /**
   * Called by the object resolver whenever FunctionData or one of its nested symbols changes.
   * @param {TcHmi.ObjectResolver.IWatchResultObject<CylinderStruct | null>} data
   */
  __onFunctionDataResolved(data) {
    if (!this.__isAttached) {
      this.__suspendObjectResolver('FunctionData');
    }
    if (data.error !== TcHmi.Errors.NONE) {
      // A failed binding must not leave stale data enabled.
      this.__functionData = null;
      Cylinder.__logError('FunctionData', data);
    } else {
      this.__functionData = data.value;
    }
    this.__render();
    TcHmi.EventProvider.raise(this.__id + '.onPropertyChanged', {
      propertyName: 'FunctionData',
    });
  }

  // ===========================================================================
  // Rendering
  // ===========================================================================

  /** Updates the complete control from FunctionData, localization and the active event. */
  __render() {
    if (!this.__elementTemplateRoot) {
      throw new Error('Cylinder template is not initialized.');
    }
    /** @type {TcHmi.Locale.LocalizationReader} */
    const texts = this.__localization.get();
    this.__renderHeader(texts);
    this.__renderDirections(texts);
    // Must run before the status, because a changed source clears the displayed event.
    this.__syncEventSource();
    this.__renderStatus(texts);
  }

  /**
   * Name, optional image and the four supplementary texts.
   * @param {TcHmi.Locale.LocalizationReader} texts
   */
  __renderHeader(texts) {
    const data = this.__functionData;
    const custom = data?.Custom;
    const elements = this.__elements;

    const name = data?.Name || texts.get('Cylinder');
    elements.name.text(name).attr('title', name);

    [custom?.Text1, custom?.Text2, custom?.Text3, custom?.Text4].forEach((text, index) => {
      elements['text' + (index + 1)].text(text ?? '').attr('title', text ?? '');
    });

    // The CSS hides the default cylinder symbol while a custom image is shown.
    this.__elementTemplateRoot?.attr('data-has-image', String(Boolean(custom?.Image)));
    elements.image.prop('hidden', !custom?.Image);
    if (custom?.Image) {
      elements.image.attr('src', custom.Image);
    } else {
      elements.image.removeAttr('src');
    }
  }

  /**
   * Both direction buttons with their command binding and position feedback.
   * @param {TcHmi.Locale.LocalizationReader} texts
   */
  __renderDirections(texts) {
    const data = this.__functionData;
    const manualMode = data?.Custom?.ManualMode === true;
    const directions = [data?.Symbols?.ButtonLeft, data?.Symbols?.ButtonRight];

    this.__buttons.forEach((button, index) => {
      const direction = directions[index];
      const { button: host, state, stateLabel } = this.__sideElements[index];
      const directionLabel = texts.get(SIDES[index].labelKey);
      const source = direction?.Symbol;
      const hasCommand = source instanceof TcHmi.Symbol;
      const label = direction?.Custom?.Text ?? '';
      const image = direction?.Custom?.Image ?? '';
      const enabled = Boolean(this.__isAttached && manualMode && hasCommand);

      // Button appearance: data attributes drive the CSS, the tooltip explains why it is locked.
      host.attr('data-command-enabled', String(enabled));
      host.attr('data-has-icon', String(Boolean(image)));
      host.attr('data-has-label', String(Boolean(label)));
      host.attr('title', !hasCommand ? texts.get('NoCommandSymbol')
        : !manualMode ? texts.get('ManualReleaseMissing')
          : tchmi_format_string(texts.get('CommandHint'), label || directionLabel));
      // Empty labels stay empty; the direction name remains available for screen readers.
      button.getElement().attr('aria-label', label || directionLabel);
      button.setText(label);
      button.setIcon(image);
      button.setIconHorizontalAlignment(label ? 'Left' : 'Center');

      // Rebind only when the command reference changes, so feedback updates keep a pressed button alive.
      if (source !== this.__buttonSources[index]) {
        // Disabling first releases the old command before it is replaced.
        button.setIsEnabled(false);
        // Buttons own their StateSymbol; do not hand them the resolver's shared reference.
        button.setStateSymbol(hasCommand ? new TcHmi.Symbol({
          expression: source.getExpression().toString(),
          ctx: source.getContext(),
        }) : null);
        this.__buttonSources[index] = source;
      }
      button.setIsEnabled(enabled);

      // Position feedback: missing feedback is "unknown", not an inactive end position.
      const feedback = direction?.Custom?.State;
      const known = typeof feedback === 'boolean';
      const feedbackLabel = texts.get(!known ? 'NoFeedback'
        : feedback ? 'EndPositionActive' : 'EndPositionInactive');
      state.attr('data-active', known ? String(feedback) : 'unknown');
      state.css('--cylinder-feedback-color', direction?.Custom?.StateColor || 'var(--cylinder-success)');
      Cylinder.__setText(stateLabel, feedbackLabel);
      state.attr('aria-label', tchmi_format_string(
        texts.get('PositionFeedback'), directionLabel, feedbackLabel,
      ));
    });
  }

  /**
   * The single status bar. An active event has priority over the operating status.
   * @param {TcHmi.Locale.LocalizationReader} [texts]
   */
  __renderStatus(texts = this.__localization.get()) {
    const data = this.__functionData;
    const manualMode = data?.Custom?.ManualMode === true;
    const directions = [data?.Symbols?.ButtonLeft, data?.Symbols?.ButtonRight];
    const positions = directions.map((direction) => direction?.Custom?.State);
    const commands = directions.map((direction) => direction?.Symbol instanceof TcHmi.Symbol);
    const unknownPosition = positions.some((position) => typeof position !== 'boolean');

    const positionLabel = texts.get(
      unknownPosition ? 'PositionUnknown'
        : positions[0] && positions[1] ? 'BothEndPositionsActive'
          : positions[0] ? 'LeftEndPositionActive'
            : positions[1] ? 'RightEndPositionActive' : 'NoEndPositionActive',
    );

    // Operating status in order of priority: data, commands, manual release, feedback, guidance.
    let kind = 'warning';
    let text;
    if (!data) {
      text = texts.get('ConnectFunctionData');
    } else if (!commands[0] && !commands[1]) {
      text = texts.get('NoCommandSymbols');
    } else if (!commands[0] || !commands[1]) {
      text = tchmi_format_string(
        texts.get('MissingDirectionCommand'), texts.get(SIDES[commands[0] ? 1 : 0].labelKey),
      );
    } else if (!manualMode) {
      kind = 'locked';
      text = texts.get('ManualReleaseRequired');
    } else if (unknownPosition || (positions[0] && positions[1])) {
      text = positionLabel;
    } else {
      kind = positions[0] || positions[1] ? 'ready' : 'info';
      text = tchmi_format_string(texts.get('CombinedStatus'), positionLabel, texts.get('HoldToMove'));
    }

    // An active EventLogger alarm replaces the operating status.
    const event = this.__activeEvent;
    if (event) {
      kind = event.severity >= TcHmi.Server.Events.Severity.Error ? 'error'
        : event.severity === TcHmi.Server.Events.Severity.Warning ? 'warning' : 'info';
      text = event.text || event.name;
    }

    const { status, statusText } = this.__elements;
    status.attr('data-kind', kind);
    status.attr('data-event', String(Boolean(event)));
    Cylinder.__setText(statusText, text);
    // Warnings additionally show the current position in the tooltip.
    const showTextOnly = event || text === positionLabel || kind === 'ready' || kind === 'info';
    statusText.attr('title', showTextOnly ? text
      : tchmi_format_string(texts.get('CombinedStatus'), text, positionLabel));
  }

  // ===========================================================================
  // EventLogger subscription
  // ===========================================================================

  /** Restarts the source watch when FunctionData supplies a different source symbol. */
  __syncEventSource() {
    const source = this.__functionData?.Symbols?.EventLogger?.Symbol;
    if (source === this.__eventSource) {
      return;
    }
    this.__eventSource = source;
    this.__stopEventWatch();
    this.__startEventWatch();
  }

  /** Watches the symbol that contains the source name and resubscribes when the name changes. */
  __startEventWatch() {
    const source = this.__eventSource;
    if (!this.__elementTemplateRoot || !this.__isAttached || !source || this.__destroyEventWatch) {
      return;
    }
    this.__destroyEventWatch = source.watch((data) => {
      // Ignore late callbacks of a detached control or a replaced source symbol.
      if (!this.__isAttached || source !== this.__eventSource) {
        return;
      }
      let name = '';
      if (data.error !== TcHmi.Errors.NONE) {
        Cylinder.__logError('EventLogger', data);
      } else if (typeof data.value !== 'string') {
        TcHmi.Log.error('Cylinder EventLogger: expected a string source name.');
      } else {
        name = data.value;
      }
      if (name !== this.__eventSourceName || !this.__eventSubscription) {
        this.__eventSourceName = name;
        this.__subscribeEvents();
      }
    });
  }

  /** Stops the source watch and the subscription. */
  __stopEventWatch() {
    this.__destroyEventWatch?.();
    this.__destroyEventWatch = undefined;
    this.__eventSourceName = '';
    this.__unsubscribeEvents();
  }

  /** Subscribes directly to the server's ListEvents symbol for the active source. */
  __subscribeEvents() {
    this.__unsubscribeEvents();
    const name = this.__eventSourceName;
    if (!this.__isAttached || !name) {
      return;
    }
    // The token identifies this subscription; responses of replaced subscriptions are dropped.
    /** @type {{id: number | null}} */
    const subscription = { id: null };
    this.__eventSubscription = subscription;
    subscription.id = TcHmi.Server.subscribeEx([{
      symbol: EVENT_SYMBOL,
      commandOptions: ['SendErrorMessage'],
      // Raised EventLogger alarms whose source name contains the configured name.
      filter: [
        { path: 'domain', comparator: '==', value: EVENT_DOMAIN },
        { logic: 'AND' },
        { path: 'params::sourceName', comparator: 'contains', value: name },
        { logic: 'AND' },
        { path: 'alarmState', comparator: '==', value: TcHmi.Server.Events.AlarmState.Raised },
      ],
      // Only the most severe, then newest event is displayed.
      orderBy: 'severity DESC, timeRaised DESC',
      limit: 1,
    }], TcHmi.Config.get().tcHmiServer.websocketIntervalTime, null, (data) => {
      if (subscription === this.__eventSubscription) {
        this.__onEventsReceived(data);
      }
    });
  }

  /**
   * Handles a ListEvents response and shows the first event in the status bar.
   * @param {TcHmi.Server.IResultObject<any, TcHmi.Server.Events.RawServerEvent[]>} data
   */
  __onEventsReceived(data) {
    // Errors can occur on the connection, the request or the single command.
    const command = data.response?.commands?.[0];
    const error = data.error !== TcHmi.Errors.NONE
      ? data.details ?? { code: data.error, message: TcHmi.Errors[data.error] }
      : data.response?.error ?? command?.error;
    if (error) {
      TcHmi.Log.error('Cylinder EventLogger: ' + TcHmi.Log.buildMessage(error));
    }
    const values = command?.readValue;
    const event = !error && Array.isArray(values) && values.length > 0
      ? TcHmi.Server.Events.parseServerEvent(values[0]) : null;
    // Payload events have no text or severity and are not displayed.
    this.__setActiveEvent(event && !TcHmi.Server.Events.isPayload(event) ? event : null);
  }

  /** Ends the current ListEvents subscription and clears the displayed event. */
  __unsubscribeEvents() {
    const subscription = this.__eventSubscription;
    this.__eventSubscription = undefined;
    if (subscription?.id != null) {
      TcHmi.Server.unsubscribeEx(subscription.id, null, (data) => {
        if (data.error !== TcHmi.Errors.NONE) {
          Cylinder.__logError('EventLogger', data);
        }
      });
    }
    this.__setActiveEvent(null);
  }

  /**
   * Stores the displayed event; only the status bar depends on it.
   * @param {TcHmi.Server.Events.Message | TcHmi.Server.Events.Alarm | null} event
   */
  __setActiveEvent(event) {
    const changed = event !== null || this.__activeEvent !== null;
    this.__activeEvent = event;
    if (changed && this.__elements.status) {
      this.__renderStatus();
    }
  }

  // ===========================================================================
  // Helpers
  // ===========================================================================

  /**
   * Writes text only when it changed, avoiding needless DOM updates and screen reader announcements.
   * @param {JQuery} element
   * @param {string} text
   */
  static __setText(element, text) {
    if (element.text() !== text) {
      element.text(text);
    }
  }

  /**
   * Logs a framework result object with a consistent prefix.
   * @param {string} area
   * @param {{error: number, details?: TcHmi.IErrorDetails}} data
   */
  static __logError(area, data) {
    TcHmi.Log.error('Cylinder ' + area + ': ' + TcHmi.Log.buildMessage(
      data.details ?? { code: data.error, message: TcHmi.Errors[data.error] },
    ));
  }
}

TcHmi.Controls.registerEx(
  'Cylinder',
  'TcHmi.Controls.SystemEngineering_Framework',
  Cylinder,
);
