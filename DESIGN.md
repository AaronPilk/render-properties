# Render Properties design direction

Apply this direction to the public website, member app, and admin app. The product should feel polished and intuitive on desktop and phones.

## Visual language

- Use rounded corners on interface surfaces and controls. Avoid a square, boxy look.
- Use layered shadows and translucent or glass-like materials to create depth. Floating navigation and controls are appropriate places for translucent material.
- Include dynamic, moving materials and responsive interaction feedback. Keep motion comfortable and respect reduced-motion, reduced-transparency, and increased-contrast preferences.
- Keep content and forms easy to read. Adapt layouts, touch targets, and navigation to phone and desktop sizes.

User direction, December 4, 2026: “for UIUX we dont use squres we use rounded corners, shadows, glass featuers and floating dynamic moving materials”.

## Design references

When doing UI work, use the user-requested `emil-design-eng`, `ask-emil`, `apple-design`, and `apple-design:apple-design-hig` skills as appropriate. The web implementation should draw from their principles while remaining clear and usable across desktop, iOS, and Android.

## Public website reference, December 4, 2026

The owner selected RendProp (rendprop.com and local Rendprop AI design source) as the visual reference, not as a product/content reference. Use immersive property photography, floating glass navigation, large concise headings, soft rounded surfaces and confident spacing. Palette: deep blue #174B86 / #102F54, white, warm orange #F79432. Remove ornamental tiny arrows, dashes, starbursts and generic decorative glyphs. Functional disclosure controls and genuine workflow step numbering remain meaningful.

Public website and signed-in workspace retain separate navigation and purposes. Do not copy RendProp's image-generation product, prices, testimonials or availability claims. The homepage workspace illustration is explicitly sample data, not a screenshot of real accounts. Property imagery is illustrative. See rebuild/design/ASSETS.md for asset sources.

Render Properties' product copy describes implemented features without promising unconfigured automation, lead volume, territory rights, pricing, or native app availability. Preview indexing stays off. Rebuild scripts generate full public HTML independently of member React code.
