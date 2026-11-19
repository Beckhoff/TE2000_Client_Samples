import * as express from "express";
import * as fs from "node:fs";
import * as process from "node:process";


// Find the paths to the framework and controls packages from the tsconfig.json file.
// ********************************
const tsconfig = fs.readFileSync(process.cwd() + '/tsconfig.json', 'utf-8');
/** @type {{ compilerOptions: { paths?: Record<string, string[]> }; files?: string[]; include?: string[]; }} */
const tsconfigObj = JSON.parse(tsconfig);
// string like "./../Packages/Beckhoff.TwinCAT.HMI.Framework.14.8.48/runtimes/native1.12-tchmi/*"
// (Visual Studio regenerates tsconfig.json from tsconfig.tpl.json, with or without the leading "./")
/** @param {string | undefined} path */
const toSolutionPath = (path) => path?.replace(/^(\.\/)?\.\.\//, '').replace(/\/\*$/, '');
const frameworkPath = toSolutionPath(tsconfigObj?.compilerOptions?.paths?.["Beckhoff.TwinCAT.HMI.Framework/*"]?.at(0));
if (!frameworkPath) {
    throw new Error('Could not find path to TcHmiFramework package via tsconfig.json');
}
const controlsPath = toSolutionPath(tsconfigObj?.compilerOptions?.paths?.["Beckhoff.TwinCAT.HMI.Controls/*"]?.at(0));
if (!controlsPath) {
    throw new Error('Could not find path to TcHmiControls package via tsconfig.json');
}

// The framework imports libraries like "acorn" by name. Its Manifest.json maps these names to files (esmoduleImports).
// ********************************
const frameworkManifest = fs.readFileSync(process.cwd() + '/../' + frameworkPath + '/Manifest.json', 'utf-8');
/** @type {{ esmoduleImports?: { imports: Record<string, string> }[] }} */
const frameworkManifestObj = JSON.parse(frameworkManifest.replace(/^\uFEFF/, ''));
/** @type {Record<string, string>} */
const frameworkImports = {};
for (const entry of frameworkManifestObj.esmoduleImports ?? []) {
    for (const [name, file] of Object.entries(entry.imports)) {
        frameworkImports[name] = `../${frameworkPath}/${file}`;
    }
}

export default {
    // Jasmine-browser decides how to load files (script or es module) based on their file extension
    esmFilenameExtension: '.esm.js',

    srcDir: "../",
    srcFiles: [
        // Basic config to prevent full framework load
        "SystemEngineering_UnitTests/spec/support/flags.js",
        // Libs of the TcHmiFramework which are loaded as scripts in the browser (not as modules)
        `${frameworkPath}/Lib/jquery.min.js`,
        `${frameworkPath}/Lib/tslib.js`,

        // Load the framework as module.
        // This works because it has a matching file extension as defined here in esmFilenameExtension
        `${frameworkPath}/index.esm.js`,

        // Code under test will be imported by the spec files
    ],

    // These files contain the tests itself
    specDir: "spec",
    specFiles: [
        // Loaded as module because of the file extension (see esmFilenameExtension)
        "**/*[sS]pec.esm.js"
    ],

    env: {
        stopSpecOnExpectationFailure: false,
        stopOnSpecFailure: false,
        random: false,
    },
    browser: {
        name: "chrome",
    },

    // The mockup helper fetches the Template.html of the controls under test
    // (see GenerateTemplateElement in mockupHelper.ts),
    // so the package directories are provided via the test webserver under these urls.
    middleware: {
        "/SystemEngineering_Framework": express.static(
            "../SystemEngineering_Framework"
        ),
        "/Beckhoff.TwinCAT.HMI.Controls": express.static(
            "../" + controlsPath
        ),
    },

    // Tell the browser how to load an import via package name (like "Beckhoff.TwinCAT.HMI.Framework/") to a relative path
    importMap: {
        imports: {
            ...frameworkImports,
            "Beckhoff.TwinCAT.HMI.Framework/": `../${frameworkPath}/`,
            "Beckhoff.TwinCAT.HMI.Controls/": `../${controlsPath}/`,
            "SystemEngineering_Framework/": "../SystemEngineering_Framework/",
        }
    },
    modulesWithSideEffectsInSrcFiles: true
};
