# iNSEED frontend — reading guide

This is a formatted, commented copy of the uploaded frontend. The project is the same application, not a redesign. All existing images, text, CSS values, artwork coordinates, routes, contact address, form logic, package versions and deployment settings have been retained. No existing defects, unused code or overriding rules were cleaned up.

## 1. How the website starts

```text
index.html (contains the root element)
  -> src/main.tsx (mounts React and imports global CSS)
      -> src/App.tsx (routing and shared layout)
          -> Navbar
          -> Home, About or Contact (depending on the route)
          -> Footer
```

`main.tsx` starts React with `createRoot`. `App.tsx` uses `HashRouter` to choose which page to display from the URL. The `RouteEffects` helper changes the browser tab title and scrolls to the top when the route changes. Unknown routes redirect to Home. The navbar and footer are outside `Routes`, so they are shared by all three pages.

## 2. Recommended reading order

| Read | What you will learn |
| --- | --- |
| `src/main.tsx` | How React starts |
| `src/App.tsx` | How the pages and navigation are connected |
| `src/constants/site.ts` | How shared information is defined once |
| `src/components/layout/Navbar.tsx` | Rendering navigation links from an array |
| `src/components/layout/Footer.tsx` | Reusing the brand and links |
| `src/components/ui/SectionLabel.tsx` | A small reusable component and its children prop |
| `src/pages/Home.tsx` | Sections, image imports, SVG layers, feature data |
| `src/pages/About.tsx` | Student artwork, mission/vision cards and photo clipping |
| `src/components/ui/PhotoComposition.tsx` | Props and conditional artwork rendering |
| `src/pages/Contact.tsx` | Form handling, React state and the contact artwork |
| `src/utils/gmail.ts` | Encoding form values into a Gmail URL |
| `src/index.css` | Global styling, layouts, responsive rules and later overrides |
| `src/pages/Contact.css` | Contact-only layout overrides |
| `vite.config.ts` | React/Tailwind plugins and relative deployment base |

## 3. The React and TypeScript syntax used here

- `import ... from ...` brings in components, functions or image assets from another file. `../` means one folder up, `../../` means two folders up.
- `export default function Home()` defines a reusable component that another file can import as its default export.
- JSX looks like HTML, but is part of TypeScript. A component name begins with a capital letter. `className` attaches a CSS class.
- Curly braces inside JSX evaluate a JavaScript expression. For example, `src={campus}` uses the URL returned by the imported campus image.
- Props are the arguments supplied to a component. `PhotoComposition` receives `src`, `alt`, `variant` and an optional `priority` flag.
- `map()` turns each item of an array into a rendered element. The `advantages` array in Home contains the four features; the navbar maps over `NAVIGATION`. `key` identifies each item to React.
- `condition && ...` renders the following JSX only when the condition is true. `condition ? a : b` selects one of two values.
- `useState('')` holds a value between renders. Contact stores its status notice in this way. `setNotice` changes that value and React renders the new message.
- `useId()` creates an identifier used by the SVG definitions in Contact and PhotoComposition. The SVG fill and crop references must match their definition IDs.
- `type` describes the expected shape of data at compile time. `priority?: boolean` is optional. `as const` tells TypeScript to retain literal values.
- Comments inside JSX use `{/* explanation */}`. Normal TypeScript comments use `//`; CSS comments use `/* explanation */`.

## 4. How the illustrations are built

Home's upper artwork is an inline SVG inside `Home.tsx`. The lower student artwork uses `PhotoComposition`. Both About illustrations are inline SVGs. Contact has its own `ContactCampusArtwork` function.

| SVG element / attribute | What it controls |
| --- | --- |
| `viewBox` | Internal coordinate system; the entire drawing scales with the displayed SVG |
| `x`, `y` | Top-left position of a rectangle or image |
| `cx`, `cy` | Centre of a circle |
| `r` | Circle radius |
| `rx` | Rounded rectangle corner radius |
| `width`, `height` | Size of a rectangle or image |
| `fill` | Interior colour or gradient |
| `stroke`, `strokeWidth` | Outline colour and thickness |
| `path d` | Shape instructions: M moves, L draws a line, Q draws a quadratic curve, A draws an arc, Z closes a shape |
| `defs` / `linearGradient` | Reusable gradient definitions; stops control colour and opacity |
| `clipPath` | Limits the visible portion of an image (used for the lower About campus photo and Contact facade) |
| `preserveAspectRatio` | Controls how the image fits its assigned area without stretching |

SVG paints later elements in front of earlier ones, so the order of the arc, yellow/blue shapes, photos and translucent circles is important. The square-root expression in the yellow dot coordinates comes from the circle equation; the existing numerical values have not been changed or independently corrected.

## 5. How the CSS controls the design

Read the numbered comments in `index.css`. A selector such as `.hero` targets elements with that class. A selector with two class names separated by a space targets a descendant. `::before` and `::after` create decorative pseudo-elements (such as the short yellow label line and the highlight behind words).

| CSS property / concept | Meaning in this website |
| --- | --- |
| `@theme`, `var(...)` | Tailwind theme tokens and reusable values |
| `display: grid`, `grid-template-columns` | Divide a section into columns |
| `display: flex`, `gap` | Arrange links, buttons and icons and set space between them |
| `padding` / `margin` | Space inside / outside a box |
| `font-size`, `font-weight`, `line-height` | Text size, thickness and line spacing |
| `position: relative` / `absolute` | Create a local reference frame / position a decoration within it |
| `z-index` | Stacking order of positioned HTML elements |
| `overflow: visible` / `clip` | Let artwork extend beyond its box / clip overflowing content |
| `transform: translateX(...)` | Shift the About artwork horizontally without changing its original layout allocation |
| `clamp(min, preferred, max)` | Make a value responsive while enforcing bounds |
| `vw`, `cqw`, `%`, `px` | Viewport width, query-container width, relative percentage, CSS pixels |
| `@media` | Apply rules only when a screen-width or other media condition matches |

**Important:** The file has several later rules that override earlier ones. In general, equal-specificity declarations later in the CSS take precedence, while more specific selectors can win over less specific ones. The original rule order, duplicate selectors and values have been retained deliberately. Some older composition rules are still present even though the corresponding page now renders an inline SVG. Do not assume every retained selector is currently used.

For learning, use your browser's Inspect tool and the Styles/Computed panels to find the active CSS rule for an element. Test adjustments there in your own working copy; they are not automatically written to the source file.

## 6. How the contact form works

1. `Contact.tsx` renders the name, email, subject and message fields.
2. The submit handler calls `preventDefault()` to stop the browser's normal form submission.
3. `FormData` reads the inputs by their `name` attributes. The code converts them to strings, trims whitespace and checks for empty values.
4. `buildGmailComposeUrl` in `src/utils/gmail.ts` creates a message body and uses `URLSearchParams` to encode it and the subject.
5. `window.open` opens the Gmail draft with `CONTACT_EMAIL` (from `src/constants/site.ts`) as the recipient.
6. The visitor reviews the draft and presses Send in Gmail. Nothing is submitted directly to the backend or stored in the database. The status notice tells the visitor what to do next.

The separate clickable email address also opens Gmail compose. It does not depend on the form fields.

## 7. How to use this copy

You can extract the ZIP into a separate folder and open `frontend/Inseed-website` in VS Code to study it. Your uploaded archive and live repository were not modified. No need to replace working files merely to read this version.

If you want to run this copy independently, install dependencies from the retained lockfile with `npm ci` in the extracted application folder, then use `npm run dev`. The downloaded source package omits `node_modules`; do not copy over the installed dependencies in your existing project. Use the Node version appropriate for your project's dependencies (the existing deployment workflow specifies Node 26).

## 8. Verification scope

Twelve TypeScript/TSX files were syntax-transpiled and compared as JavaScript syntax trees (ignoring formatting, comments and redundant parentheses). The two CSS files were compared as parsed selector/declaration trees with comments excluded; all rule and declaration values and ordering match. The other twenty original project files, including assets and package lock, are byte-identical. No full Vite production build, lint or browser test was performed here; run them locally if you choose to adopt this copy. This is a readability-only deliverable, not a fix or deployment.
