# SystemEngineering_Framework

TwinCAT HMI controls for System Engineering.

> Hinweis: Dieses Control wurde mithilfe von KI erstellt.

## Cylinder manual operation

Use `TcHmi.Controls.SystemEngineering_Framework.Cylinder` and bind its **FunctionData**
attribute (`data-tchmi-functiondata`) to
`TcHmi.Controls.SystemEngineering_Framework.CylinderStruct`.
The type is registered in the framework, not the HMI project's schema.

```html
<div id="Cylinder1"
     data-tchmi-type="TcHmi.Controls.SystemEngineering_Framework.Cylinder"
     data-tchmi-width="480" data-tchmi-height="200"
     data-tchmi-functiondata="%i%Cylinder1Data%/i%"></div>
```

Create the internal symbol `Cylinder1Data` with that structure, or replace the
binding with your application's data source:

- `Name`: cylinder name.
- `Custom.ManualMode`: enables manual operation only when `true`.
- `Custom.Text1` to `Text4`: supplementary labels.
- `Custom.Image`: optional image URL relative to the HMI application.
- `Symbols.ButtonLeft` / `ButtonRight`:
  - `Symbol`: writable Boolean symbol **reference**, not its current Boolean value.
    For nested symbol expressions use `ReferenceResolution=Value`, e.g.
    `%s%ADS.PLC1.MAIN.bManualLeft|ReferenceResolution=Value%/s%`.
  - `Custom.Text` / `Image`: button text and image URL, taken directly from the
    resolved structure. Empty or omitted text keeps the button text empty.
    Icons use `background-size: contain`, centered without text or left-aligned
    beside supplied text.
  - `Custom.State`: position feedback, independent of the command.
  - `Custom.StateColor`: active feedback color; empty uses green.
- `Symbols.EventLogger.Symbol`: optional string symbol reference containing the
  event source name. The control subscribes directly to the server symbol
  `ListEvents` and shows the most severe active TwinCAT EventLogger alarm of
  that source in the status bar.

Nested symbol expressions are resolved and watched by the framework. A null
`FunctionData`, failed binding or missing command reference disables operation.
The native Beckhoff buttons use momentary operation (press/release), not toggling.
Configure operator permissions using the control's inherited TwinCAT HMI access
rights. PLC interlocks and safety functions must remain in the PLC; the HMI
manual-mode flag is not a safety function.

Images are used as supplied; prepend an application-specific image base path in
the binding if necessary. The sample PLC uses application theme-resource
expressions for its cylinder and direction images. The object resolver follows
theme changes without replacing the command bindings. Both sample cylinder
variants consume the resolved image paths without adding another base path.

### Operator layout

The card separates momentary commands (large side buttons), position feedback
(labeled indicators), and additional text (center). A single status bar combines
operating guidance, position status and active events; there is no separate
header badge or center status message.
Empty button labels stay empty; localized direction names remain available as
tooltips and accessible button labels. Missing feedback is explicitly
unknown, not an inactive position. Custom position colors are retained.
Long names and supplementary texts have full-text tooltips.

The default size is 480 x 200 px; use at least 320 x 180 px for touch operation
with a message line. Short controls retain the status bar and show compact
position indicators on the buttons instead of separate indicator labels.
Both Base and Base-Dark are supported.

Active events take priority in the same bar. There is no embedded EventLine
control: the control holds its own `ListEvents` subscription (filter: domain
`TcHmiEventLogger`, `params::sourceName` contains the source name, alarm state
raised; ordered by severity, then newest `timeRaised`; limit 1). The event text
replaces the operating status; errors and critical events use the error icon,
warnings the warning icon, other severities the info icon. The subscription is
renewed when the source name changes and removed on detach and destroy.
Without an active event, status priority is: missing data, missing command references, missing manual
release, unknown/ambiguous feedback, then normal position and hold-to-move
guidance. Icons distinguish warnings, locked manual operation, confirmed end
positions and neutral information. Text remains visible alongside the icon.
The manual-release status reflects `Custom.ManualMode`, not a confirmed PLC
connection or the current user's operating permissions.

When embedded in `TcHmiParametersAndFunctions`, the card header (name and icon)
is hidden without reserving an empty row, and the card background is transparent.
The standalone card retains its themed background. The outer border,
corner radius and shadow are removed, and content-sized hosts fit the controls
instead of reserving the standalone card height. Disabled buttons and the unified
status bar still indicate a missing hand-mode release. The HTML attribute name matches the
`data-tchmi-functiondata` supplied by that control.

Colors derive from the application's `--tchmi-*` palette in both themes. The
default cylinder icon comes from the provided HMI theme asset collection and is
packaged locally as `Cylinder/Icons/cylinder.svg`; its mask follows the theme color.

### Language switching

Built-in status labels, tooltips and accessible button and position labels
follow the active TwinCAT HMI language. German (`de`) and English (`en`) are
registered in the control description through `Cylinder/Lang/Language.*.json`.
Switch the application language using the standard language selector or
`TcHmi.Locale.load('en')` / `TcHmi.Locale.load('de')`. The control updates in place
without rebuilding its command bindings.

Application-provided `Name`, `Custom.Text1` to `Text4` and button `Custom.Text`
are preserved. To make those texts switchable as well, supply localization
expressions such as `%l%L_CylinderName%/l%` in `FunctionData` and define the keys
in the HMI application's localization files. The existing object resolver keeps
these expressions live. Event messages use the localized text supplied by the server.
Code comments and diagnostic log messages are in English.

### Functions

The control is implemented in [Cylinder/Cylinder.js](Cylinder/Cylinder.js) as the
ES module class `Cylinder` (base class `TcHmi.Controls.System.TcHmiControl`) and is
registered as `TcHmi.Controls.SystemEngineering_Framework.Cylinder`.
Functions starting with `__` are internal and are not meant to be called by an application.

#### Public API

| Function                                | Description |
| --------------------------------------- | ----------- |
| `setFunctionData(valueNew, options?)`   | Setter of the attribute **FunctionData** (`data-tchmi-functiondata`). Passes the value to the object resolver, which resolves and watches nested symbol expressions. `null` resets to the default value (no data). |
| `getFunctionData()`                     | Returns the resolved `CylinderStruct`, `null` after a reset or a failed binding, or `undefined` before the first value. |
| `destroy()`                             | Ends the EventLogger subscription and the source watch, disables and destroys both buttons (this releases a held command and destroys their command symbol copies). Does nothing while `__keepAlive` is set. |

Every change of FunctionData raises `<id>.onPropertyChanged` with `propertyName: 'FunctionData'`.

#### Life cycle

These functions are called by the framework:

| Function       | Description |
| -------------- | ----------- |
| `__previnit()` | Finds the template, caches its elements and creates the two native `TcHmiButton` children (momentary, initially disabled) via `TcHmi.ControlFactory.createEx`. |
| `__init()`     | Renders the initial state and watches the control localization; a language change only re-renders. |
| `__attach()`   | Renders again (enables the buttons if allowed) and starts the EventLogger source watch. |
| `__detach()`   | Disables both buttons and stops the source watch and the `ListEvents` subscription. |

#### Rendering

| Function                          | Description |
| --------------------------------- | ----------- |
| `__onFunctionDataResolved(data)`  | Object resolver callback. Stores the value (or `null` on an error, which is logged), renders and raises `onPropertyChanged`. |
| `__render()`                      | Full update: header, directions, event source, status bar (in this order). |
| `__renderHeader(texts)`           | Name (default: localized "Cylinder"), `Text1` to `Text4` with tooltips and the optional image. |
| `__renderDirections(texts)`       | Per direction: button text, icon, tooltip, accessible label and the enabled state (attached, `Custom.ManualMode === true` and a command symbol). Rebinds the button only if the command reference changed, with an own copy of the symbol. Shows the position feedback (`true`, `false` or `unknown`). |
| `__renderStatus(texts?)`          | Status bar: an active event has priority; otherwise missing data, missing commands, missing manual release, unknown/both end positions, then position with hold-to-move guidance. Sets `data-kind` (`info`, `ready`, `locked`, `warning`, `error`) for the icon. |

#### EventLogger subscription

| Function                   | Description |
| -------------------------- | ----------- |
| `__syncEventSource()`      | Restarts the watch when FunctionData provides a different `Symbols.EventLogger.Symbol`. |
| `__startEventWatch()`      | Watches the source name symbol (only while attached) and resubscribes when the name changes. |
| `__stopEventWatch()`       | Ends the source watch and the subscription. |
| `__subscribeEvents()`      | Subscribes to `ListEvents` with `TcHmi.Server.subscribeEx` (filter: domain `TcHmiEventLogger`, `params::sourceName` contains the name, alarm state raised; `severity DESC, timeRaised DESC`; limit 1). No subscription for an empty name. |
| `__onEventsReceived(data)` | Handles a response: logs connection, request or command errors and shows the first event via `__setActiveEvent`. Payload events are ignored. |
| `__unsubscribeEvents()`    | Ends the subscription with `TcHmi.Server.unsubscribeEx` and clears the displayed event. |
| `__setActiveEvent(event)`  | Stores the displayed event and re-renders only the status bar. |

Each subscription has its own token; responses of a replaced or ended subscription are ignored.

#### Helpers

| Function                      | Description |
| ----------------------------- | ----------- |
| `Cylinder.__setText(element, text)` | Writes the text only if it changed (no unnecessary DOM updates or screen reader announcements). |
| `Cylinder.__logError(area, data)`   | Logs a framework result object as `Cylinder <area>: <message>`. |

Module constants: `SIDES` (order and localization key of the two directions),
`EVENT_SYMBOL` (`ListEvents`) and `EVENT_DOMAIN` (`TcHmiEventLogger`).

### Validation

The unit tests of the control are in the separate project [SystemEngineering_UnitTests](../SystemEngineering_UnitTests)
of the solution. They run with Jasmine in the browser against the real TwinCAT HMI
framework, following the Beckhoff sample `ExampleControls/UnitTests`. From the
`SystemEngineering_UnitTests` folder:

```powershell
npm install        # once
npm run test:ci    # headless Chrome; npm test opens the interactive runner
```

The tests replace the HMI server and the EventLogger source symbol with spies; they do not operate a PLC.
Build `SystemEngineering_Framework.hmiextproj` with the installed TwinCAT HMI
MSBuild tools to validate the framework project.
