# Verifying a dashboard edit

## Served markup checks (single curl, fresh per request)
curl -s http://127.0.0.1:8768/ | grep -c '<pattern>'  → count == 1 means present, 0 means removed.
Byte counts for assets: `curl -s <url> | wc -c` (piping avoids curl's exit-23 write error on this host).

| Purpose | Pattern |
|---|---|
| New top bar | `class="tfilters"` (expect 1) |
| Old state pills removed | `class="tstate"` (expect 0) |
| Sidebar slot kept | `id="side-slot"` (expect 1) |
| Old filters moved out | `class="brain-filters"` (expect 0) |
| Dock nav intact | `data-v="bots"` (expect 1) |
| No dead JS hooks | `querySelectorAll('#tstate .sp')` count 0 |

## Live browser verification (authoritative for color/font/hover)
The harness CAN drive the real app: `new_tab("http://127.0.0.1:8768/")`, wait_for_load, sleep a few seconds. Confirm `document.title` is the app (not the roster page) before trusting its DOM.
- getComputedStyle is GROUND TRUTH for color, font-family, border, transform, box-shadow — more reliable than a full-frame vision description, which conflates small widgets with neighbouring cards and misreports colors. Read e.g. `getComputedStyle(document.querySelector('.tf-lbl')).fontFamily` / `.color`.
- After a JS edit, regression-check `typeof window.tBrain` and `typeof window.setJarvisState` are defined (not undefined) — an undefined global means a syntax error killed the inline script block.
- Verify :hover without a real mouse: `click_at_xy(cx,cy)` on the element (centre from getBoundingClientRect) leaves a REAL `:hover` active — then check `el.matches(':hover')` and, for descendant rules, `img.matches('.appbtn:hover img.dicon')`. CDP `Input.dispatchMouseEvent` usually times out, and `DOM.querySelector` can resolve against a different tab (nodeId 0 / stale) — if forcePseudoState is used, confirm the node belongs to the dashboard tab first.
- The harness browser may not tick CSS transition clocks: a computed transform/border read mid-hover can still show the pre-hover value even though the rule matches. To screenshot the true hover design, set inline `el.style.transition='none'` after hovering — target values apply instantly. On a real desktop the transition animates normally.
- Read computed style AFTER transitions settle (~1.5s): border-color/transform transition over .2–.25s, so an immediate read shows mid-transition (still-old) values.
- For a small element, crop vision_analyze with region=[x1,y1,x2,y2] from getBoundingClientRect (screenshot is 1× DPR; read PNG IHDR bytes 16:24 for width/height) instead of asking about the full frame.
- Overflow probe (content must fit its box): per `.botcard`, `scrollHeight === clientHeight` and no descendant whose `getBoundingClientRect()` right/bottom exceeds the card's by >1px. All-zero means nothing spills past the border. Run it at the user's real width, not only the harness viewport.
- capture_screenshot() for the visual record; the desktop plugin window itself cannot be driven, so user screenshots corroborate.

## Inline-script syntax check after a JS edit
app.html carries TWO inline `<script>` blocks; one bad byte anywhere kills all of them.
```
python - <<'EOF'
import re
s=open('app.html',encoding='utf-8').read()
for i,b in enumerate(re.findall(r'<script>(.*?)</script>', s, re.S)):
    open(f'/tmp/blk{i}.js','w',encoding='utf-8').write(b)
EOF
node --check /tmp/blk0.js && node --check /tmp/blk1.js   # both must print nothing
```
Then exercise runtime paths, not just parse: `showView('<each view id>')` and assert `.on`
— a hoisted `const` from an edited else-block parses clean but throws on every call.

## Reload
After any edit the app window must be reloaded (Ctrl+R) to render the new bytes.
