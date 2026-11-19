// Unit tests for the Cylinder control of SystemEngineering_Framework.
// The control runs with the real TcHmi framework and real TcHmiButton children in the browser.
// The server (ListEvents subscription) and the source name symbol are replaced by jasmine spies,
// so no TwinCAT HMI server or PLC is needed.
//
// Without loaded language files the control localization returns the key itself,
// so the expected status texts below are localization keys (see Cylinder/Lang/Language.*.json).
// MockupHelper also loads the TcHmi.* API
import { attachControl, cleanupSystem, createControl, detachControl, prepareSystemForControlType, } from "../helpers/mockupHelper.js";
import { Control as TcHmiButton } from "Beckhoff.TwinCAT.HMI.Controls/dist/TcHmiButton/TcHmiButton.esm.js";
import { Cylinder } from "SystemEngineering_Framework/Cylinder/Cylinder.js";
const controlType = "TcHmi.Controls.SystemEngineering_Framework.Cylinder";
const buttonType = "TcHmi.Controls.Beckhoff.TcHmiButton";
/** Complete FunctionData sample: left end position active, both command symbols bound. */
function createFunctionData(manualMode = true) {
    return {
        Name: 'Cylinder 1',
        Custom: { ManualMode: manualMode, Text1: 'A', Text2: 'B', Text3: 'C', Text4: 'D', Image: 'image.svg' },
        Symbols: {
            ButtonLeft: {
                Custom: { Text: 'Retract', State: true, StateColor: 'rgb(0, 128, 255)' },
                Symbol: new TcHmi.Symbol('%i%CylinderLeft%/i%'),
            },
            ButtonRight: {
                Custom: { Text: 'Extend', State: false },
                Symbol: new TcHmi.Symbol('%i%CylinderRight%/i%'),
            },
        },
    };
}
/** Raw ListEvents entry of a raised EventLogger alarm. */
function createRawAlarm(text, severity) {
    const now = new Date().toISOString();
    return {
        domain: 'TcHmiEventLogger',
        name: 'Alarm',
        payloadType: TcHmi.Server.Events.Type.Alarm,
        localizedString: text,
        timeReceived: now,
        payload: {
            name: 'Alarm', domain: 'TcHmiEventLogger', severity, timeRaised: now, params: { sourceName: 'Cylinder1' },
            id: 1, alarmState: TcHmi.Server.Events.AlarmState.Raised,
            confirmationState: TcHmi.Server.Events.ConfirmationState.NotRequired, timeCleared: null, timeConfirmed: null,
        },
    };
}
describe("Cylinder", () => {
    let control;
    let subscriptions;
    beforeEach(async () => {
        // The Cylinder creates two TcHmiButton children via TcHmi.ControlFactory.createEx.
        await prepareSystemForControlType(buttonType, TcHmiButton);
        await prepareSystemForControlType(controlType, Cylinder);
        // Server mockup: capture every ListEvents subscription and its response callback.
        subscriptions = [];
        let nextId = 1;
        spyOn(TcHmi.Server, 'subscribeEx').and.callFake(((commands, _interval, _options, callback) => {
            const id = nextId++;
            subscriptions.push({ id, commands, callback });
            return id;
        }));
        spyOn(TcHmi.Server, 'unsubscribeEx');
        control = await createControl(controlType, Cylinder);
    });
    afterEach(() => {
        // cleanup all mockup'ed controls after each run
        cleanupSystem();
    });
    // --- Helpers to read the rendered template ---------------------------------------------
    const find = (selector) => control.getElement()[0].querySelector(selector);
    const statusText = () => find('.cylinder-status-text').textContent;
    const statusKind = () => find('.cylinder-status').getAttribute('data-kind');
    const buttons = () => control['__buttons'];
    /** Ids of subscriptions that have not been unsubscribed. */
    const activeSubscriptions = () => {
        const removed = TcHmi.Server.unsubscribeEx.calls.allArgs().map((args) => args[0]);
        return subscriptions.filter((subscription) => !removed.includes(subscription.id));
    };
    /** Simulates a successful ListEvents response. */
    const respond = (subscription, events) => {
        subscription.callback({ error: TcHmi.Errors.NONE, response: { commands: [{ symbol: 'ListEvents', readValue: events }] } });
    };
    describe("Initialization", () => {
        it("creates two native buttons inside the button hosts", () => {
            expect(buttons().length).toBe(2);
            expect(buttons().every((button) => button instanceof TcHmiButton)).toBe(true);
            expect(find('.cylinder-button-left').contains(buttons()[0].getElement()[0])).toBe(true);
            expect(find('.cylinder-button-right').contains(buttons()[1].getElement()[0])).toBe(true);
        });
        it("asks for FunctionData and keeps both buttons disabled", () => {
            expect(statusText()).toBe('ConnectFunctionData');
            expect(statusKind()).toBe('warning');
            expect(buttons().map((button) => button.getIsEnabled())).toEqual([false, false]);
        });
    });
    describe("FunctionData", () => {
        it("renders name, texts, image and position feedback", () => {
            control.setFunctionData(createFunctionData());
            expect(find('.cylinder-name').textContent).toBe('Cylinder 1');
            expect(find('.cylinder-text4').textContent).toBe('D');
            expect(find('.cylinder-image').getAttribute('src')).toBe('image.svg');
            expect(find('.cylinder-state-left').getAttribute('data-active')).toBe('true');
            expect(find('.cylinder-state-left').style.getPropertyValue('--cylinder-feedback-color')).toBe('rgb(0, 128, 255)');
            expect(find('.cylinder-state-right').getAttribute('data-active')).toBe('false');
            expect(buttons()[0].getText()).toBe('Retract');
        });
        it("enables the buttons only with manual release and a command symbol", () => {
            const data = createFunctionData(false);
            control.setFunctionData(data);
            expect(buttons().map((button) => button.getIsEnabled())).toEqual([false, false]);
            expect(statusText()).toBe('ManualReleaseRequired');
            expect(statusKind()).toBe('locked');
            data.Custom.ManualMode = true;
            control.setFunctionData(data);
            expect(buttons().map((button) => button.getIsEnabled())).toEqual([true, true]);
            expect(statusKind()).toBe('ready');
            data.Symbols.ButtonRight.Symbol = null;
            control.setFunctionData(data);
            expect(buttons().map((button) => button.getIsEnabled())).toEqual([true, false]);
            expect(statusText()).toBe('MissingDirectionCommand');
            expect(statusKind()).toBe('warning');
        });
        it("distinguishes unknown, both and no end positions", () => {
            const data = createFunctionData();
            delete data.Symbols.ButtonRight.Custom.State;
            control.setFunctionData(data);
            expect(find('.cylinder-state-right').getAttribute('data-active')).toBe('unknown');
            expect(statusText()).toBe('PositionUnknown');
            data.Symbols.ButtonRight.Custom.State = true;
            control.setFunctionData(data);
            expect(statusText()).toBe('BothEndPositionsActive');
            data.Symbols.ButtonLeft.Custom.State = false;
            data.Symbols.ButtonRight.Custom.State = false;
            control.setFunctionData(data);
            expect(statusKind()).toBe('info');
        });
        it("hands each button its own copy of the command symbol and keeps it on feedback updates", () => {
            const data = createFunctionData();
            control.setFunctionData(data);
            const command = buttons()[0].getStateSymbol();
            expect(command).not.toBe(data.Symbols.ButtonLeft.Symbol);
            expect(command.getExpression().toString()).toBe('%i%CylinderLeft%/i%');
            data.Custom.Text1 = 'Updated';
            control.setFunctionData(data);
            expect(find('.cylinder-text1').textContent).toBe('Updated');
            expect(buttons()[0].getStateSymbol()).toBe(command);
        });
        it("replaces and destroys the old command copy on a rebind", () => {
            const data = createFunctionData();
            control.setFunctionData(data);
            const oldCommand = buttons()[0].getStateSymbol();
            const destroySpy = spyOn(oldCommand, 'destroy').and.callThrough();
            data.Symbols.ButtonLeft.Symbol = new TcHmi.Symbol('%i%OtherLeft%/i%');
            control.setFunctionData(data);
            expect(destroySpy).toHaveBeenCalled();
            expect(buttons()[0].getStateSymbol().getExpression().toString()).toBe('%i%OtherLeft%/i%');
        });
        it("disables operation again when FunctionData is reset", () => {
            control.setFunctionData(createFunctionData());
            control.setFunctionData(null);
            expect(buttons().map((button) => button.getIsEnabled())).toEqual([false, false]);
            expect(statusText()).toBe('ConnectFunctionData');
            expect(find('.cylinder-image').hidden).toBe(true);
        });
    });
    describe("EventLogger", () => {
        let source;
        let emitSourceName;
        let stopWatch;
        /** FunctionData with an EventLogger source symbol whose watch is controlled by the test. */
        const bindSource = (symbol) => {
            const data = createFunctionData();
            data.Symbols.EventLogger = { Symbol: symbol };
            control.setFunctionData(data);
            return data;
        };
        beforeEach(() => {
            source = new TcHmi.Symbol('%i%EventSource%/i%');
            stopWatch = jasmine.createSpy('stopWatch');
            spyOn(source, 'watch').and.callFake(((callback) => {
                emitSourceName = callback;
                return stopWatch;
            }));
        });
        it("subscribes to ListEvents with a filter for the source name", () => {
            bindSource(source);
            expect(subscriptions.length).toBe(0);
            emitSourceName({ error: TcHmi.Errors.NONE, value: 'Cylinder1' });
            expect(subscriptions.length).toBe(1);
            const command = subscriptions[0].commands[0];
            expect(command.symbol).toBe('ListEvents');
            expect(command.filter).toEqual([
                { path: 'domain', comparator: '==', value: 'TcHmiEventLogger' },
                { logic: 'AND' },
                { path: 'params::sourceName', comparator: 'contains', value: 'Cylinder1' },
                { logic: 'AND' },
                { path: 'alarmState', comparator: '==', value: TcHmi.Server.Events.AlarmState.Raised },
            ]);
            expect(command.orderBy).toBe('severity DESC, timeRaised DESC');
            expect(command.limit).toBe(1);
        });
        it("shows the active event in the status bar and falls back to the operating status", () => {
            bindSource(source);
            emitSourceName({ error: TcHmi.Errors.NONE, value: 'Cylinder1' });
            respond(subscriptions[0], [createRawAlarm('Cylinder timeout', TcHmi.Server.Events.Severity.Error)]);
            expect(statusText()).toBe('Cylinder timeout');
            expect(statusKind()).toBe('error');
            expect(find('.cylinder-status').getAttribute('data-event')).toBe('true');
            respond(subscriptions[0], [createRawAlarm('Check sensor', TcHmi.Server.Events.Severity.Warning)]);
            expect(statusKind()).toBe('warning');
            respond(subscriptions[0], []);
            expect(statusText()).toBe('CombinedStatus');
            expect(statusKind()).toBe('ready');
            expect(find('.cylinder-status').getAttribute('data-event')).toBe('false');
        });
        it("resubscribes when the source name changes and unsubscribes for an empty name", () => {
            bindSource(source);
            emitSourceName({ error: TcHmi.Errors.NONE, value: 'Cylinder1' });
            emitSourceName({ error: TcHmi.Errors.NONE, value: 'Cylinder2' });
            expect(TcHmi.Server.unsubscribeEx).toHaveBeenCalledWith(subscriptions[0].id, null, jasmine.any(Function));
            expect(activeSubscriptions().map((s) => s.commands[0].filter[2])).toEqual([
                { path: 'params::sourceName', comparator: 'contains', value: 'Cylinder2' },
            ]);
            emitSourceName({ error: TcHmi.Errors.NONE, value: '' });
            expect(activeSubscriptions().length).toBe(0);
        });
        it("ignores late responses of a replaced source symbol", () => {
            bindSource(source);
            emitSourceName({ error: TcHmi.Errors.NONE, value: 'Cylinder1' });
            const old = subscriptions[0];
            const data = createFunctionData();
            data.Symbols.EventLogger = { Symbol: new TcHmi.Symbol('%i%OtherSource%/i%') };
            spyOn(data.Symbols.EventLogger.Symbol, 'watch').and.returnValue(() => { });
            control.setFunctionData(data);
            expect(stopWatch).toHaveBeenCalled();
            expect(activeSubscriptions().length).toBe(0);
            respond(old, [createRawAlarm('Stale', TcHmi.Server.Events.Severity.Error)]);
            expect(statusText()).not.toBe('Stale');
        });
        it("stops watch and subscription on detach and restarts them on attach", () => {
            bindSource(source);
            emitSourceName({ error: TcHmi.Errors.NONE, value: 'Cylinder1' });
            detachControl(control);
            expect(stopWatch).toHaveBeenCalled();
            expect(activeSubscriptions().length).toBe(0);
            expect(buttons().map((button) => button.getIsEnabled())).toEqual([false, false]);
            attachControl(control);
            expect(source.watch).toHaveBeenCalledTimes(2);
            emitSourceName({ error: TcHmi.Errors.NONE, value: 'Cylinder1' });
            expect(activeSubscriptions().length).toBe(1);
            expect(buttons().map((button) => button.getIsEnabled())).toEqual([true, true]);
        });
    });
    describe("Destroy", () => {
        it("unsubscribes, stops the source watch and destroys the buttons with their commands", () => {
            const source = new TcHmi.Symbol('%i%EventSource%/i%');
            const stopWatch = jasmine.createSpy('stopWatch');
            let emitSourceName = () => { };
            spyOn(source, 'watch').and.callFake(((callback) => {
                emitSourceName = callback;
                return stopWatch;
            }));
            const data = createFunctionData();
            data.Symbols.EventLogger = { Symbol: source };
            control.setFunctionData(data);
            emitSourceName({ error: TcHmi.Errors.NONE, value: 'Cylinder1' });
            const [left, right] = buttons();
            const destroyLeft = spyOn(left, 'destroy').and.callThrough();
            const destroyRight = spyOn(right, 'destroy').and.callThrough();
            const destroyCommand = spyOn(left.getStateSymbol(), 'destroy').and.callThrough();
            control.destroy();
            expect(stopWatch).toHaveBeenCalled();
            expect(activeSubscriptions().length).toBe(0);
            expect(destroyLeft).toHaveBeenCalled();
            expect(destroyRight).toHaveBeenCalled();
            expect(destroyCommand).toHaveBeenCalled();
            expect(buttons().length).toBe(0);
        });
    });
});
//# sourceMappingURL=CylinderSpec.esm.js.map