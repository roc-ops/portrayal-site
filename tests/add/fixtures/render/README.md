# Render fixtures for /add (Portrayal #1949)

Both are Portrayal's `spec/tests/fixtures/overlay-example/devices/example/overlay-switch/device.yaml`
at add-a-device 0bf5ad1a0, changed the way `spec/tests/test_proposal_render_js.py` changes it:

- `two-configs/device.yaml`: with a second configuration, `one-psu` (the second supply slot empty), so
  its rear differs from the base's and its front does not.
- `draft/device.yaml`: cut back to the front and rear, a proposal that reaches only `draft`; the kit
  reports top, bottom, left and right missing.
