// This file will be imported (as module) by the unit test spec files to mockup the TcHmi framework
// and create controls for testing.
// Adapted from the Beckhoff TE2000_Client_Samples (ExampleControls/UnitTests, Zero-Clause BSD).
// Difference to the sample: templates are preloaded, so controls can also be created synchronously.
// This is needed because the Cylinder creates its TcHmiButton children via TcHmi.ControlFactory.createEx,
// which compiles child controls synchronously.

// The following files are not part of the public API and may change without notice
// but are needed for the mockup of controls in unit tests.

// Load code to fill the TcHmi namespace with all needed types and functions
import 'Beckhoff.TwinCAT.HMI.Framework/dist/index/TcHmi.js';
import { ControlAttributeType, ControlAttributeValueType } from 'Beckhoff.TwinCAT.HMI.Framework/dist/System/_Types.js';
import type { IManifestControlModuleData, IPackage } from 'Beckhoff.TwinCAT.HMI.Framework/dist/System/_Types.js';
import { Data } from 'Beckhoff.TwinCAT.HMI.Framework/dist/System/System.js';
import { __rebuildLocalizationCache as rebuildLocalizationCache } from 'Beckhoff.TwinCAT.HMI.Framework/dist/API/Localization.js';
import { accessManager } from 'Beckhoff.TwinCAT.HMI.Framework/dist/System/AccessManager.js';
import { bindingManager } from 'Beckhoff.TwinCAT.HMI.Framework/dist/System/BindingManager.js';
import { controlManager } from 'Beckhoff.TwinCAT.HMI.Framework/dist/System/ControlManager.js';
import { triggerManager } from 'Beckhoff.TwinCAT.HMI.Framework/dist/System/TriggerManager.js';
import type { Binding } from 'Beckhoff.TwinCAT.HMI.Framework/dist/System/Binding.js';

/** Where the test webserver provides the Template.html of each control type (see middleware in jasmine-browser.js). */
export const mappingControlTypeToFolders = new Map<string, {
    /** package folder (url prefix of the test webserver) */
    packageFolder: string;
    /** control folder */
    controlFolder: string;
}>([
    ["TcHmi.Controls.SystemEngineering_Framework.Cylinder", {
        packageFolder: "SystemEngineering_Framework",
        controlFolder: "Cylinder"
    }],
    ["TcHmi.Controls.Beckhoff.TcHmiButton", {
        packageFolder: "Beckhoff.TwinCAT.HMI.Controls",
        controlFolder: "TcHmiButton"
    }],
]);

/**
 * Prepares the mockup system for one control type.
 * Mockups some basic system services to start most controls and preloads the template.
 * Call this function multiple times if embedded controls are needed.
 * @param controlType controlType as fqn like TcHmi.Controls.Beckhoff.TcHmiButton
 */
export async function prepareSystemForControlType<
    C extends TcHmi.Controls.System.TcHmiControl = TcHmi.Controls.System.TcHmiControl,
>(
    controlType: string,
    controlConstructor: TcHmi.Controls.baseTcHmiControlConstructor<C>,
    options?: {
        keepBindingManager?: boolean;
        keepTriggerManager?: boolean;
        nugetId?: string;
        basePath?: string;
    },
) {
    nameToClassMap.set(controlType, controlConstructor);
    templateCache.set(controlType, await GenerateTemplateElement(controlType));

    const controlTypeArray = controlType.split('.');
    const controlTypeScopedName = controlTypeArray.pop();
    const controlNamespace = controlTypeArray.join('.');
    /* **************** fill/cleanup internal data of framework ****************/
    if (!Data.Modules.controls) {
        Data.Modules.controls = {
            map: new Map(),
            array: [],
            urlMap: new Map(),
        };
    }
    Data.Modules.controls.map.set(controlType, {
        error: TcHmi.Errors.NONE,
        description: {
            name: controlTypeScopedName,
            namespace: controlNamespace,
        } as TcHmi.ControlDescription,
        package: {
            basePath: options?.basePath ? '/' + options.basePath : '/Beckhoff.TwinCAT.HMI.Controls',
            name: options?.nugetId ?? 'Beckhoff.TwinCAT.HMI.Controls',
        } as IPackage,
        manifestData: {
            basePath: controlTypeScopedName,
        } as IManifestControlModuleData,
    });
    rebuildLocalizationCache();
    /* **************** mockup main APIs of framework internals ****************/
    if (!jasmine.isSpy(controlManager.getControlsCache)) {
        spyOn(controlManager, 'getControlsCache').and.callFake(() => {
            return mockupControls;
        });
    }
    if (!jasmine.isSpy(controlManager.compile)) {
        // Used by TcHmi.ControlFactory.createEx: creates embedded controls synchronously.
        // The logical parent is set, so the effective IsEnabled state follows the parent like at runtime.
        spyOn(controlManager, 'compile').and.callFake((elem, parent, _options) => {
            const subType = elem.getAttribute('data-tchmi-type')!;
            const subConstructor = nameToClassMap.get(subType);
            if (!subConstructor) {
                throw new Error(`Missing call of prepareSystemForControlType for '${subType}'`);
            }
            const subControl = createControlSync(subType, subConstructor, { controlId: elem.id, parent });
            return { error: TcHmi.Errors.NONE, control: subControl as any };
        });
        spyOn(controlManager, 'destruct').and.callFake((_ctrl) => { });
        spyOn(controlManager, 'getDescriptionTypes').and.callFake((type) => [
            'TcHmi.Controls.System.TcHmiControl',
            type!,
        ]);
        spyOn(controlManager, 'getDescriptionAttributeByPropertyName').and.callFake((_type, _propertyName) => {
            return null;
        });
        spyOn(controlManager, 'getAttributeByPropertyName').and.callFake((_control, _propertyName) => {
            return null;
        });
        spyOn(controlManager, 'checkControlGeometryByControl').and.callFake((_ctrl) => { });
    }

    if (!jasmine.isSpy(triggerManager.register) && !options?.keepTriggerManager) {
        spyOn(triggerManager, 'register').and.callFake((_triggerArr) => () => { });
    }
    if (!jasmine.isSpy(bindingManager.getBinding) && !options?.keepBindingManager) {
        spyOn(bindingManager, 'getBinding').and.callFake((_control, _propertyName) => null);
        spyOn(bindingManager, 'getBindingsByControl').and.callFake((_control) => undefined);
        spyOn(bindingManager, 'createBinding').and.callFake((_expr, _propertyName, _c) => ({}) as Binding);
        spyOn(bindingManager, 'removeBinding').and.callFake((_propertyName, _control, _bResetSetter) => { });
    }

    if (!jasmine.isSpy(accessManager.checkAccess)) {
        spyOn(accessManager, 'checkAccess').and.callFake((_control, _requestedAccessright): boolean | null => true);
        spyOn(accessManager, 'setControlRightOverride').and.callFake(
            (_control, _accessrightToOverride, _forcedRight): void => { },
        );
        spyOn(accessManager, 'getCurrentUserConfig').and.callFake(() => ({
            state: TcHmi.Server.userConfigState.noAuthRequired,
            userIsInGroups: ['__SystemUsers'],
            name: null,
            domain: null,
            locale: '',
            configLocale: 'project',
            timeFormatLocale: undefined,
            configTimeFormatLocale: undefined,
            timeZone: undefined,
            configTimeZone: undefined,
            timeZoneOffset: 0,
            clientIp: '',
            defaultAuthExtension: 'TcHmiUserManagement',
            defaultUserGroup: '',
            clientCertificate: null,
            autoLogOffMilliSeconds: null,
            session: null,
            errorMessage: '',
        }));
    }
}

/**
 * Cleans up the mockup system.
 * Detaches all mockup'ed controls and forgets the prepared control types.
 */
export function cleanupSystem() {
    for (const control of mockupControls.values()) {
        // Detach to remove event listener and other stuff
        if (control['__isAttached']) {
            control.__detach();
        }
    }
    mockupControls.clear();
    nameToClassMap.clear();
    templateCache.clear();
    rebuildLocalizationCache();
}

/**
 * Creates a real control instance from a constructor.
 * Calls __previnit, __init, and __attach functions.
 * DOM elements from Template.html will be available.
 * Attention: This does not call any setters (position, size or data)!
 *
 * @param controlType controlType as fqn like "TcHmi.Controls.Beckhoff.TcHmiButton"
 * @param controlConstructor control constructor object
 */
export async function createControl<C extends TcHmi.Controls.System.TcHmiControl = TcHmi.Controls.System.TcHmiControl>(
    controlType: string,
    controlConstructor: TcHmi.Controls.baseTcHmiControlConstructor<C>,
    options?: {
        /** name of the id. Defaults to 'controlId' */
        controlId?: string;
        /** Should the control be detached? Defaults to false */
        detached?: boolean;
    },
): Promise<C> {
    if (!templateCache.has(controlType)) {
        templateCache.set(controlType, await GenerateTemplateElement(controlType));
    }
    return createControlSync(controlType, controlConstructor, options);
}

/**
 * Synchronous variant of createControl. The template must have been loaded by prepareSystemForControlType.
 */
export function createControlSync<C extends TcHmi.Controls.System.TcHmiControl = TcHmi.Controls.System.TcHmiControl>(
    controlType: string,
    controlConstructor: TcHmi.Controls.baseTcHmiControlConstructor<C>,
    options?: {
        controlId?: string;
        detached?: boolean;
        /** Logical parent for embedded controls (set by the compile mockup). */
        parent?: TcHmi.Controls.System.TcHmiControl | null;
    },
): C {
    const element = templateCache.get(controlType);
    if (!element) {
        throw new Error(
            "Template of control type " + controlType + " is not loaded. Call prepareSystemForControlType first."
        );
    }
    const controlId = options?.controlId ?? 'controlId';
    /* **************** create instance ****************/
    let rawControl: C;
    try {
        rawControl = new controlConstructor(
            $('<div id="' + controlId + '"></div>'),
            $('<div id="pcElem"></div>'),
            GenerateAttributeList(controlType, controlId),
        );
    } catch (ex) {
        throw new Error(
            `Failed to create a control with type ${controlType}. Perhaps you lack this call: \nprepareSystemForControlType('${controlType}', ...);`,
            { cause: ex },
        );
    }
    rawControl
        .getElement()
        .empty()
        .append(element.cloneNode(true) as typeof element);
    rawControl.__setPcElement($('<div></div>'));
    if (options?.parent) {
        options.parent.__addChild(rawControl);
    }

    /* **************** start life cycle code to initialize ****************/
    expect(function () {
        rawControl.__previnit.call(rawControl);
    })
        .withContext('<' + controlType + '>.__previnit')
        .not.toThrow();
    expect(function () {
        rawControl.setGridRowIndex.call(rawControl, 0);
        rawControl.setGridColumnIndex.call(rawControl, 0);
    })
        .withContext('<' + controlType + '>.setGridRowIndex/setGridColumnIndex')
        .not.toThrow();

    rawControl.__setLifeCycleState(LifeCycleState.AttributesInitialized);
    expect(function () {
        rawControl.__init.call(rawControl);
    })
        .withContext('<' + controlType + '>.__init should not throw')
        .not.toThrow();

    spyOn<any>(rawControl, '__requestAsyncWork').and.callFake(() => {
        rawControl['__doAsyncWork'].call(rawControl);
        return;
    });

    if (!options?.detached) {
        /* **************** fake attach ****************/
        rawControl.__setLifeCycleState(LifeCycleState.Attached);
        expect(function () {
            rawControl.__attach.call(rawControl);
        })
            .withContext('<' + controlType + '>.__attach should not throw')
            .not.toThrow();
    }

    if (!options?.parent) {
        // A top level control has no enabled parent view in the mockup; children inherit this state.
        spyOn(rawControl as any, 'getIsEnabled').and.returnValue(true);
    }
    if (!jasmine.isSpy(TcHmi.Access.checkAccess)) {
        spyOn(TcHmi.Access, 'checkAccess').and.returnValue(true);
    }

    mockupControls.set(controlId, rawControl);
    return rawControl;
}

/** Runs the framework life cycle steps for detaching a control. */
export function detachControl(control: TcHmi.Controls.System.TcHmiControl) {
    control.__setLifeCycleState(LifeCycleState.Detached);
    control.__detach();
}

/** Runs the framework life cycle steps for (re)attaching a control. */
export function attachControl(control: TcHmi.Controls.System.TcHmiControl) {
    control.__setLifeCycleState(LifeCycleState.Attached);
    control.__attach();
}

/* ********************* Needed for framework tests only ********************* */

/** key is the control id */
const mockupControls = new Map<string, TcHmi.Controls.System.TcHmiControl>();
const nameToClassMap = new Map<
    string,
    TcHmi.Controls.baseTcHmiControlConstructor<TcHmi.Controls.System.TcHmiControl>
>();
/** Preloaded Template.html root element per control type. */
const templateCache = new Map<string, HTMLElement>();

/**
 * Fetches the Template.html of a control via the test webserver.
 * @param controlType controlType as fqn like TcHmi.Controls.Beckhoff.TcHmiButton
 */
export async function GenerateTemplateElement(controlType: string) {
    const { packageFolder, controlFolder } = mappingControlTypeToFolders.get(controlType) ?? {};
    if (!packageFolder || !controlFolder) {
        throw new Error("Unknown control type: " + controlType);
    }
    // fetch template from jasmine "middleware" config
    const response = await fetch(`/${packageFolder}/${controlFolder}/Template.html`);
    if (!response.ok) {
        throw new Error(
            "Could not fetch template for control type " + controlType
        );
    }
    const templateHtml = await response.text();
    const tempDiv = document.createElement("div");
    tempDiv.innerHTML = templateHtml?.replace(/{Id}/g, "controlId") ?? "";
    return (tempDiv.firstElementChild ?? tempDiv) as HTMLElement;
}

/**
 * Minimal attribute list with type and id.
 * @param controlType controlType as fqn like TcHmi.Controls.Beckhoff.TcHmiButton
 */
export function GenerateAttributeList(
    controlType: string,
    controlId = 'controlId',
): TcHmi.Controls.ControlAttributeList {
    return {
        'data-tchmi-type': {
            name: 'data-tchmi-type',
            valueType: ControlAttributeValueType.Simple,
            type: ControlAttributeType.Control,
            descr: null,
            value: controlType,
        },
        'id': {
            name: 'id',
            valueType: ControlAttributeValueType.Simple,
            type: ControlAttributeType.Control,
            descr: null,
            value: controlId,
        },
    } as TcHmi.Controls.ControlAttributeList;
}

// copy from System/_Types.ts, because it is not exported and needed for the mockup
const enum LifeCycleState {
    // Constructed = 0,
    // PrevInitialized = 10,
    AttributesInitialized = 15,
    // Initialized = 20,
    Attached = 30,
    /** Will be detached in the near future. */
    StartDetaching = 36,
    /** Will not be detached in near the future. */
    StopDetaching = 37,
    Detached = 40,
    // Destroy must be handled by the control itself
}
