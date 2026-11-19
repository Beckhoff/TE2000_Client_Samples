// Keep these lines for a best effort IntelliSense in the editor.
// When this file is migrated to TypeScript in the future this line must be removed.
/// <reference path="./../../../Packages/Beckhoff.TwinCAT.HMI.Framework.14.8.48/runtimes/native1.12-tchmi/TcHmi.d.ts" />

// Loaded as classic script before the framework: suppress framework logging
// and prevent the framework from starting a full application (server connection, views, ...).
TCHMI_CONSOLE_LOG_LEVEL = 0;
TCHMI_UNITTEST_MODE = true;
