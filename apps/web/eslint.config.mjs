import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTypeScript from "eslint-config-next/typescript";

// A link inside the app must load the page. Without a load the browser cannot
// warn before typed text in the form is lost.
const pageLoad = "Use <a>, so that the browser can warn before text is lost.";

export default defineConfig([
  ...nextVitals,
  ...nextTypeScript,
  globalIgnores([".next/**", "out/**", "next-env.d.ts", "public/**"]),
  {
    rules: {
      // It asks for <Link>, the opposite of the rule below.
      "@next/next/no-html-link-for-pages": "off",
      "no-restricted-imports": [
        "error",
        {
          paths: [
            { name: "next/link", message: pageLoad },
            { name: "next/form", message: pageLoad },
            {
              name: "next/navigation",
              importNames: ["useRouter", "redirect", "permanentRedirect"],
              message: pageLoad,
            },
          ],
        },
      ],
    },
  },
]);
