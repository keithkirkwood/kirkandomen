import js from "@eslint/js";
import globals from "globals";
import { jsdoc } from "eslint-plugin-jsdoc";
import eslintConfigPrettier from "eslint-config-prettier/flat";
import { defineConfig, globalIgnores } from "eslint/config";

export default defineConfig([
    globalIgnores(["venv/", ".venv/"]),
    {
        files: ["**/*.{js,mjs,cjs}"],
        plugins: { js },
        extends: ["js/recommended"],
        languageOptions: { globals: globals.browser },
        rules: {
            "no-var": "error",
            "prefer-const": "error",
        },
    },
    jsdoc({
        files: ["frontend/js/**/*.js"],
        config: "flat/recommended-error",
        rules: {
            "jsdoc/require-description": "error",
            "jsdoc/require-jsdoc": [
                "error",
                {
                    publicOnly: true,
                    require: {
                        FunctionDeclaration: true,
                        MethodDefinition: true,
                        ClassDeclaration: true,
                        ArrowFunctionExpression: true,
                        FunctionExpression: true,
                    },
                },
            ],
        },
    }),
    eslintConfigPrettier,
]);
