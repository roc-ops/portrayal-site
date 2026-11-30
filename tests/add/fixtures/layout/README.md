# Layout fixtures for /add (Portrayal #1950)

- `layout.yaml`: Portrayal's own fixture, `spec/tests/fixtures/proposal-layout/devices/example/layout-switch/layout.yaml`
  at add-a-device 0bf5ad1a0, verbatim. It expands; lint finds warnings only.
- `bad-ref.yaml`: the same with the 24-jack block's ref changed to `common/no-such-jack@1`. It expands; lint
  finds 24 L5 errors at layout line 111, at device.yaml lines 101-124.
- `no-ref.yaml`: the same with the block's `ref:` line deleted. It does not expand: one `expand` error at line 111.

Comments are kept out of the two variants so their line numbers stay the original's.
