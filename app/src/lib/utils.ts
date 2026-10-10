import { createCn } from "cn/config"

/**
 * Слияние классов Tailwind. Свои размеры текста из index.css объявлены явно:
 * без этого text-caption или text-small считались бы цветом и выпадали рядом
 * с text-muted-foreground.
 */
export const cn = createCn({
  extend: {
    classGroups: {
      "font-size": [{ text: ["caption", "small", "body", "subtitle", "title", "display"] }],
    },
  },
})
