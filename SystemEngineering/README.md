# SystemEngineering

This sample shows how the control `TcHmiParametersAndFunctions` shows and changes the parameters of a machine. The PLC marks the parameters with attributes, the server extension TcHmiSystemEngineering creates the mappings from them and persists the values.

![Start page of the sample](README/StartPage.png)

## Running the sample

1. Open [SystemEngineering.sln](SystemEngineering.sln) in Visual Studio or the TwinCAT XAE Shell with TwinCAT HMI Engineering installed.
2. Activate the configuration of `SystemEngineering_XAE` and start the PLC.
3. Restore the NuGet packages, build the solution and start the Live-View of `SystemEngineering_HMI`.
4. If the control shows `Update PLC symbols` with the hint `Required`, click it. The extension reads the attributes of the PLC again.
5. Select `Machine` or one of the stations in the navigation and change a parameter: enter the new value in `Prepared value` and click `Apply`.

## Overview

The solution contains these projects:

| Project                                        | Content                                                                                               |
| ---------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| [SystemEngineering_HMI](SystemEngineering_HMI) | The HMI project with the server extension TcHmiSystemEngineering and the pages of the machine.        |
| [SystemEngineering_XAE](SystemEngineering_XAE) | A PLC with a machine of six stations. Their names, cylinders and settings are marked as parameters. |
| [SystemEngineering_Framework](SystemEngineering_Framework) | Package project with the `Cylinder` control for manual operation of the cylinders.     |
| [SystemEngineering_UnitTests](SystemEngineering_UnitTests) | Jasmine unit tests for the `Cylinder` control, see its [README](SystemEngineering_UnitTests/README.md).                 |

[Desktop.view](SystemEngineering_HMI/Desktop.view) uses the layout of the TwinCAT HMI BaseTemplate from the `Beckhoff.TwinCAT.HMI.BaseTemplate` package: a header at the top, a navigation on the right and a region for the pages in the center. The navigation contains these pages:

| Page                                                                       | Content                                                                                      |
| -------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| [Machine](SystemEngineering_HMI/Pages/Machine.content)                     | `TcHmiParametersAndFunctions` with the whole machine.                                        |
| Stations, for example [InfeedContainer](SystemEngineering_HMI/Pages/Machine/InfeedContainer.content) | `TcHmiParametersAndFunctions` with one station of the machine.                               |
| [Events](SystemEngineering_HMI/Pages/Events.content)                       | `TcHmiEventGrid` with the alarms of the cylinders.                                           |
| [Settings](SystemEngineering_HMI/Pages/Settings.content)                   | The language and the theme of the HMI.                                                       |

## How it works

### 1. Mark the parameters in the PLC

The extension only reads variables with attributes. `MAIN.fbMachine` is the machine, it contains the stations, the stations contain the cylinders. A name makes a variable a node of the tree view in the control, an image for the node is optional:

```iecst
PROGRAM MAIN
VAR
    {attribute 'TcHmiSystemEng.Parameter.Name'          := 'Machine'}
    {attribute 'TcHmiSystemEng.Parameter.TreeViewImage' := 'Icons/portal/normal.svg'}
    fbMachine : FB_MachineUnit;
END_VAR
```

The parameters themselves get a name, an information text and, depending on the type, limits, a unit and a group. The settings of the cylinders in [ST_CylinderConfig](SystemEngineering_XAE/SystemEngineering_PLC/POUs/02_Projecttools/Actuator/ST_CylinderConfig.TcDUT), for example:

```iecst
{attribute 'TcHmiSystemEng.Parameter.Name'      := 'Timeout'}
{attribute 'TcHmiSystemEng.Parameter.Info'      := 'Work process timout'}
{attribute 'TcHmiSystemEng.Parameter.Min'       := 'T#0S'}
{attribute 'TcHmiSystemEng.Parameter.Max'       := 'T#30S'}
{attribute 'TcHmiSystemEng.Parameter.GroupName' := 'Time'}
{attribute 'TcHmiSystemEng.Parameter.Layer'     := '-1'}
_timeout : TIME := T#5S;
```

| Attribute                                | Meaning                                                                                       |
| ---------------------------------------- | --------------------------------------------------------------------------------------------- |
| `TcHmiSystemEng.Parameter.Name`          | Name of the parameter or the node. `@this._sStationName` reads the name from a variable.    |
| `TcHmiSystemEng.Parameter.Info`          | Information text below the name.                                                              |
| `TcHmiSystemEng.Parameter.Min`, `Max`    | Limits, which the control checks before it writes the value.                                  |
| `TcHmiSystemEng.Parameter.Unit`          | Unit next to the value, for example `mm/1` or `°C`.                                           |
| `TcHmiSystemEng.Parameter.GroupName`     | Group of parameters, which can be expanded and collapsed together.                            |
| `TcHmiSystemEng.Parameter.Layer`         | Moves the parameter up in the tree. With `-1` the settings appear directly at the cylinder. |
| `TcHmiSystemEng.Parameter.TreeViewImage` | Optional image of the node in the tree view, relative to the image path of the control.      |

The attributes are described in detail in [Parameter](https://infosys.beckhoff.com/content/1033/te2000_tc3_hmi_engineering/17282744971.html) in the Beckhoff Information System.

Besides parameters, a function block can provide a **function**: a control which the extension shows for the function block in `TcHmiParametersAndFunctions`, for example for the manual operation of a cylinder. `TcHmiSystemEng.Function.Template` selects the control, the other `Function` attributes of the function block and of its variables fill the data of the control. The template can be a **framework control** or a **user control**:

| Template          | Value of `TcHmiSystemEng.Function.Template`                                  | Example in this sample                                        |
| ----------------- | ---------------------------------------------------------------------------- | ------------------------------------------------------------- |
| Framework control | Full control type (namespace and name) of a control from a package project. | `'TcHmi.Controls.SystemEngineering_Framework.Cylinder'` in `FB_CylinderFrameworkControl` |
| User control      | Path of the `.usercontrol` file in the HMI project.                          | `'/UserControls/UcCylinder.usercontrol'` in `FB_CylinderUserControl` |

The cylinder in [FB_CylinderFrameworkControl](SystemEngineering_XAE/SystemEngineering_PLC/POUs/02_Projecttools/Actuator/FB_CylinderFrameworkControl.TcPOU) uses the framework control `Cylinder` of [SystemEngineering_Framework](SystemEngineering_Framework):

```iecst
{attribute 'TcHmiSystemEng.TreeViewImage'           := 'Icons/cylinder/normal.svg'}
{attribute 'TcHmiSystemEng.Function.Template'       := 'TcHmi.Controls.SystemEngineering_Framework.Cylinder'}
{attribute 'TcHmiSystemEng.Function.Name'           := '@this._name'}
{attribute 'TcHmiSystemEng.Function.Info'           := 'This is an cylinder information'}
{attribute 'TcHmiSystemEng.Function.Custom.Image'   := '%tr%TR_Icon_Cylinder_normal%/tr%'}
{attribute 'TcHmiSystemEng.Function.Custom.ManualMode' := '@this._manualMode'}
{attribute 'TcHmiSystemEng.Function.Custom.Text1'   := 'Base Pos'}
{attribute 'TcHmiSystemEng.Function.Custom.Text2'   := 'Work Pos'}
{attribute 'reflection'}
FUNCTION_BLOCK FB_CylinderFrameworkControl
VAR_INPUT
    I_modeCtrl : I_Mode;    // mode of the superior station/unit, source of _manualMode
END_VAR
VAR_OUTPUT
    {attribute 'TcHmiSymbol.AddSymbol'}
    inBasePos : BOOL;       // read by '@inBasePos': feedback of ButtonLeft
    {attribute 'TcHmiSymbol.AddSymbol'}
    inWorkPos : BOOL;       // read by '@inWorkPos': feedback of ButtonRight
END_VAR
VAR
    {attribute 'TcHmiSystemEng.Parameter.Name' := 'name'}
    {attribute 'TcHmiSystemEng.Parameter.Info' := 'nameOfTheCylinder'}
    _name : STRING;         // read by '@this._name': name of the function (also a parameter)

    {attribute 'instance-path'}
    {attribute 'noinit'}
    _initInstancePath : STRING(255);    // filled by the compiler with the full instance path

    {attribute 'TcHmiSystemEng.Function.Name' := 'EventLogger'}
    _instancePath : STRING(255);        // Symbols.EventLogger.Symbol: source name of the alarms

    {attribute 'TcHmiSystemEng.Function.Name'              := 'ButtonLeft'}
    {attribute 'TcHmiSystemEng.Function.Custom.Image'      := '%tr%TR_Icon_Previous_active%/tr%'}
    {attribute 'TcHmiSystemEng.Function.Custom.Text'       := 'Test'}
    {attribute 'TcHmiSystemEng.Function.Custom.State'      := '@inBasePos'}
    {attribute 'TcHmiSystemEng.Function.Custom.StateColor' := 'rgb(0,153,64)'}
    _hmiToBasePos : BOOL;   // Symbols.ButtonLeft.Symbol: written by the HMI button

    {attribute 'TcHmiSystemEng.Function.Name'              := 'ButtonRight'}
    {attribute 'TcHmiSystemEng.Function.Custom.Image'      := '%tr%TR_Icon_Next_active%/tr%'}
    {attribute 'TcHmiSystemEng.Function.Custom.Text'       := ''}
    {attribute 'TcHmiSystemEng.Function.Custom.State'      := '@inWorkPos'}
    {attribute 'TcHmiSystemEng.Function.Custom.StateColor' := 'rgb(0,153,64)'}
    _hmiToWorkPos : BOOL;   // Symbols.ButtonRight.Symbol: written by the HMI button

    _rTrigToBasePos : R_TRIG;
    _rTrigToWorkPos : R_TRIG;
    _manualMode     : BOOL; // read by '@this._manualMode': releases the HMI buttons
END_VAR

// Body: manual release and HMI commands (only a rising edge in MANUAL moves the cylinder)
_manualMode := I_modeCtrl <> 0 AND_THEN I_modeCtrl.Mode = E_Mode.MANUAL;

_rTrigToBasePos(CLK := _hmiToBasePos);
_rTrigToWorkPos(CLK := _hmiToWorkPos);

IF _rTrigToBasePos.Q AND _manualMode THEN
    BasePos();
END_IF
IF _rTrigToWorkPos.Q AND _manualMode THEN
    WorkPos();
END_IF

// FB_Init: removes the project prefix (GVL.projectPath) from the instance path
DELETE2(ADR(_initInstancePath), ADR(_instancePath), SIZEOF(_instancePath), TO_UDINT(LEN(GVL.projectPath)), 1);
```
```

The control receives these values in its attribute `FunctionData` (type `CylinderStruct`):

| Attribute                                              | At              | In `FunctionData`                    | Meaning in the `Cylinder` control                                                      |
| ------------------------------------------------------ | --------------- | ------------------------------------ | -------------------------------------------------------------------------------------- |
| `TcHmiSystemEng.Function.Template`                     | function block  | -                                    | Control of the function: a framework control by its control type (here `TcHmi.Controls.SystemEngineering_Framework.Cylinder`) or a user control by its path (for example `/UserControls/UcCylinder.usercontrol`). |
| `TcHmiSystemEng.Function.Name`                         | function block  | `Name`                               | Name in the header. `@this._name` reads it from a variable.                            |
| `TcHmiSystemEng.Function.Info`                         | function block  | -                                    | Information text of the function. The Infosys page lists `TcHmiSystemEng.Parameter.Info` (and `InfoArrayIndex`) for this purpose. |
| `TcHmiSystemEng.Function.Custom.ManualMode`            | function block  | `Custom.ManualMode`                  | Enables the buttons only if `TRUE`. Here `_manualMode`, which is `TRUE` in the mode `MANUAL`. |
| `TcHmiSystemEng.Function.Custom.Image`, `Text1`…`Text4` | function block | `Custom.Image`, `Custom.Text1`…`Text4` | Image in the header and supplementary texts.                                         |
| `TcHmiSystemEng.Function.Name := 'ButtonLeft'` / `'ButtonRight'` | `BOOL` variable | `Symbols.ButtonLeft` / `ButtonRight` | Command of the direction: the button writes `TRUE` while pressed and `FALSE` on release (`Symbol`). |
| `TcHmiSystemEng.Function.Custom.Text`, `Image`         | `BOOL` variable | `Symbols.<Button>.Custom.Text`, `Image` | Text and image of the button. An empty text keeps the button text empty.            |
| `TcHmiSystemEng.Function.Custom.State`                 | `BOOL` variable | `Symbols.<Button>.Custom.State`      | Position feedback of the direction, here `@inBasePos` / `@inWorkPos`.                  |
| `TcHmiSystemEng.Function.Custom.StateColor`            | `BOOL` variable | `Symbols.<Button>.Custom.StateColor` | Color of the active position indicator.                                               |
| `TcHmiSystemEng.Function.Name := 'EventLogger'`        | `STRING` variable | `Symbols.EventLogger.Symbol`       | Source name for the event line. The control shows the most severe raised EventLogger alarm whose source name contains this text; `_instancePath` holds the instance path of the cylinder. |

`TcHmiSystemEng.Function.Name` at the function block (the same level as `Template`) only sets the name; no symbol is transferred. At a variable below the template, the name identifies the variable, which is transferred as `Symbol` together with its `Custom` values under this name. According to Infosys, `Custom` must always be used together with a name at a variable; the cylinder also sets `Custom` values at the function block (`ManualMode`, `Image`, `Text1`, `Text2`), which the `Cylinder` control reads from `FunctionData.Custom`.

Further function attributes, which the cylinder does not use: `Function.NameArrayIndex` (display name of an array index, with the `[[index]]` placeholder), `Function.Visibility` (hides the function), `Function.Layer` (moves the function up in the tree), `Function.GroupName` (groups functions that can be expanded and collapsed together), `Function.Class` (adds a CSS class to the HTML object) and `Function.Style.MarginTop`, `MarginRight`, `MarginBottom`, `MarginLeft` (spacing). The navigation attributes `TcHmiSystemEng.Name`, `NameArrayIndex`, `TreeViewImage`, `Layer` and `Visibility` apply to the nodes of the tree view. The attributes are described in detail in [Functions](https://infosys.beckhoff.com/content/1033/te2000_tc3_hmi_engineering/19752828811.html) in the Beckhoff Information System.

The PLC evaluates the commands itself: `_hmiToBasePos` and `_hmiToWorkPos` only move the cylinder with a rising edge and in manual mode. The manual mode in the HMI is not a safety function. [FB_CylinderUserControl](SystemEngineering_XAE/SystemEngineering_PLC/POUs/02_Projecttools/Actuator/FB_CylinderUserControl.TcPOU) has the same attributes but uses the user control `UcCylinder` as template; the station `InfeedContainer` uses the framework control, `InfeedFood` the user control. The `Cylinder` control and its functions are described in the [README of SystemEngineering_Framework](SystemEngineering_Framework/README.md).

### 2. Configure the server extension

The runtime `Runtime1` of TcHmiSystemEngineering is already configured in [TcHmiSystemEngineering.Config.default.json](SystemEngineering_HMI/Server/TcHmiSystemEngineering/TcHmiSystemEngineering.Config.default.json): the ADS runtime `PLC1`, the entry path `MAIN` and the symbol `MAIN::_isInit`, which tells the extension that the PLC is initialized. The extension persists the values of all parameters and writes them to the PLC when the server starts.

### 3. Show the parameters

The pages contain the control `TcHmiParametersAndFunctions` of the `Beckhoff.TwinCAT.HMI.SystemEngineeringUtils` package. `runtime` selects the runtime of the extension, `root-path` the part of the machine which a page shows, and `image-base-path` the folder with the images of the tree view, which depends on the theme:

```html
<div id="InfeedContainer_SystemEngineeringControl"
     data-tchmi-type="TcHmi.Controls.Beckhoff.TcHmiParametersAndFunctions"
     data-tchmi-runtime="Runtime1"
     data-tchmi-root-path="fbMachine::_fbInfeedContainer"
     data-tchmi-image-base-path="%tr%TR_SystemEngineering_ImagePath%/tr%"
     data-tchmi-show-tree-view="true">
</div>
```

The page `Machine` has no `root-path` and shows the whole machine.

Machine, station and cylinder icons are packaged in each theme's
`Images/Icons` folder, using the supplied theme assets. Tree-view attributes in
the PLC are relative to `TR_SystemEngineering_ImagePath`. Cylinder function
images use `%tr%TR_Icon_Cylinder_normal%/tr%`,
`%tr%TR_Icon_Previous_normal%/tr%` and `%tr%TR_Icon_Next_normal%/tr%`, so both
cylinder controls resolve the appropriate light/dark images without adding a
second image-base prefix. Theme-resource values point to the matching supplied
icons. Station resources use the semantic names
`TR_Icon_InfeedContainer_*`, `TR_Icon_InfeedFood_*`, `TR_Icon_Inspection_*`,
`TR_Icon_Labeling_*`, `TR_Icon_Sealing_*` and `TR_Icon_Outfeed_*`, with
`normal`, `pressed` and `active` variants. Navigation bindings use these names;
image paths point into each theme's `Images/Icons` folder. Cylinder resources include `TR_Icon_Cylinder_normal` and both
`normal` and `active` variants of `TR_Icon_Previous` and `TR_Icon_Next`.
The local
`TR_SystemEngineering_ImagePath` is
equivalent to the reference `TR_ImageBasePath`.
Normal icons remain shared by some pressed/active states.
The framework control uses the active direction variants
for contrast on its highlighted buttons. After downloading the updated PLC, use
`Update PLC symbols` to refresh the cached SystemEngineering image attributes.
Only `Icons` remains as a subfolder directly under each theme's `Images` folder.
Unused legacy icon folders and their project entries are removed; splash images
and the theme logo remain directly under `Images`. All required icons already
exist in `Icons`, so no duplicate assets are retained. The stored inspection
`Station Image` path is migrated to `Icons/inspection/normal.svg`. When reusing
older external SystemEngineering parameter sets, migrate their image paths to
the corresponding `Icons/...` paths as well.

### 4. Change the machine mode

Select the `Machine` node and change `Operating mode` under parameters. Choose
`IDLE`, `MANUAL`, `AUTOMATIC` or `ERROR` and click `Apply`. After downloading the
updated PLC, use `Update PLC symbols` if the new parameter is not yet listed.

The parameter is `MAIN.fbMachine._newMode`. The machine implements the existing
`I_Mode` interface and applies the requested mode before calling its stations.
The stations pass the same mode interface to their cylinders. Only `MANUAL`
enables new HMI manual commands. Existing cylinder commands and output logic are
not reset or otherwise changed by a mode change; this is not a stop function.

The PLC starts with `IDLE`. As requested, the operating mode is a normal
SystemEngineering parameter: the extension persists it and restores it when the
HMI server starts, including `MANUAL` or `AUTOMATIC`.

Only the mode request/current-mode pattern and interface wiring from the
reference project are used. Panel inputs, station-specific transition sequences,
safety handling and additional mode events are not included. `MAIN` and the
two stations with cylinders now call their existing function blocks cyclically;
the existing cylinder startup commands are unchanged.

### 5. Localize station names

Navigation entries, station-page headings and PLC SystemEngineering station
names share the `L_Page_InfeedContainer`, `L_Page_InfeedFood`,
`L_Page_Inspection`, `L_Page_Labeling`, `L_Page_Sealing` and `L_Page_Outfeed`
localization keys. German and English texts are defined in
[de.localization](SystemEngineering_HMI/Localization/de.localization) and
[en.localization](SystemEngineering_HMI/Localization/en.localization).
Station-page filenames, content IDs, child-control IDs and navigation IDs use
the corresponding PLC station names: `InfeedContainer`, `InfeedFood`,
`Inspection`, `Labeling`, `Sealing` and `Outfeed`. The pages are registered under
`Pages/Machine/<StationName>.content`; PLC root paths remain unchanged.

## Further information

- [System Engineering](https://infosys.beckhoff.com/content/1033/te2000_tc3_hmi_engineering/17281180683.html) (documentation in Infosys)
