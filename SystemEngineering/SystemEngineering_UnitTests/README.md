# Control unit tests

Unit tests for the `Cylinder` control of the
[SystemEngineering_Framework](../SystemEngineering_Framework) project.
The setup follows the Beckhoff sample
[ExampleControls/UnitTests](https://github.com/Beckhoff/TE2000_Client_Samples/tree/master/ExampleControls/UnitTests):
the tests run with Jasmine in the browser, against the real TwinCAT HMI framework and
the real `TcHmiButton` child controls. The HMI server and the PLC are not needed:
the `ListEvents` subscription and the EventLogger source name symbol are replaced by Jasmine spies.

## Preparation

All needed software is delivered via NPM packages. To download and install these, run once

```cmd
npm install
```

in the same directory as the `package.json` file. Node.js and Chrome must be installed.

Until then, the Visual Studio build of this project fails, because the TypeScript type definitions
of Jasmine (`"types": ["jasmine"]` in `tsconfig.json`) are missing
(`error TS2688: Cannot find type definition file for 'jasmine'`).

The specs are written in TypeScript. The Visual Studio build compiles them;
outside Visual Studio `npm run build` compiles them with the TypeScript compiler of the solution's
`Microsoft.TypeScript.MSBuild` package. `npm test` and `npm run test:ci` compile automatically.

## Running tests in local browser

```cmd
npm test
```

[startTest.bat](startTest.bat) runs the same command. This produces an output which shows a url like this:

> Jasmine server is running here: http://localhost:8888

Open this url with Chrome or Firefox.

## Running tests headless

```cmd
npm run test:ci
```

runs all specs once in headless Chrome and prints the result to the console
(exit code 0 if all specs pass), for example for a build server.

## Explanation of infrastructure

- [spec/support/jasmine-browser.js](spec/support/jasmine-browser.js) has the config for the test runner.
  It reads the package paths from `tsconfig.json` and provides the templates of
  `SystemEngineering_Framework` and `Beckhoff.TwinCAT.HMI.Controls` via the test webserver.
- [spec/support/flags.js](spec/support/flags.js) disables framework initialisation and framework logging.
- [spec/helpers/mockupHelper.ts](spec/helpers/mockupHelper.ts) contains code to instantiate controls
  outside the running framework environment. Compared to the Beckhoff sample, templates are preloaded,
  so child controls created by `TcHmi.ControlFactory.createEx` are built synchronously and get their logical parent.
  It uses framework internals which are not part of the public API and may change with a framework update.
- [spec/Cylinder/CylinderSpec.esm.ts](spec/Cylinder/CylinderSpec.esm.ts) contains the tests of the `Cylinder`:
  rendering, enabling of the command buttons, command symbol (re)binding, the EventLogger subscription
  and the cleanup on detach and destroy.

Without loaded language files the control localization returns the key itself,
so the specs expect localization keys (for example `ManualReleaseRequired`) as status texts.

The framework control project itself has the code under test:

- [../SystemEngineering_Framework/Cylinder/Cylinder.js](../SystemEngineering_Framework/Cylinder/Cylinder.js)
