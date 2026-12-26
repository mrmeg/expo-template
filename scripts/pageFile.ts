/** The file a prerendered page is kept in: `/components/Button` → `components/Button.html`, `/` → `index.html` */
export const fileOf = (address: string) => `${address === "/" ? "index" : address.slice(1)}.html`;
