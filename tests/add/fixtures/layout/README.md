# Layout fixtures for /add (Portrayal #1950)

- `layout.yaml`: Portrayal's own fixture, `spec/tests/fixtures/proposal-layout/devices/example/layout-switch/layout.yaml`
  at add-a-device 0bf5ad1a0, verbatim. It expands; lint finds warnings only.

Its two variants are not files: check-browser.py's `add_fixture` derives each from `layout.yaml` with one
replace, so the difference is in view there:
- `layout/bad-ref.yaml`: the 24-jack block's ref changed to `common/no-such-jack@1`. It expands; lint finds one L5
  error x24 at layout line 111, at device.yaml lines 101-124.
- `layout/no-ref.yaml`: the block's `ref:` line deleted. It does not expand: one `expand` error at line 111.

`missing-component/device.yaml` is derived the same way from `all-in-library/device.yaml` (one jack the library
does not have, on line 443).
