# Tab alignment

Control how the tabs are distributed along the bar.

**Config key:** `align` (top-level) · **Values:** `start` (default) · `center` · `end` · `justify`

```yaml
type: custom:tabdeck-card
align: justify     # start | center | end | justify
style: pill
tabs: [ ... ]
```

| Value | Result |
| --- | --- |
| `start` | Tabs packed at the start (default). |
| `center` | Tabs centred in the bar. |
| `end` | Tabs packed at the end. |
| `justify` | Tabs stretch to share the full width equally. |

![Centered tabs](images/feature-align-center.png)

![Justified tabs](images/feature-align-justify.png)

## Notes

- Works with every bar [style](Feature-Bar-Styles) and [position](Configuration). For vertical (`left`/`right`) bars it distributes the tabs along the column.
- When the tabs don't fit, a `top` or `bottom` bar starts at the first tab and [scrolls](Feature-Scroll-Buttons), whatever the alignment.
- Pick it from the **Tab alignment** dropdown in the [visual editor](Editor).
