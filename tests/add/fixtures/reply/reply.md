Here are the files for the Example OVERLAY-SWITCH.

### device box: example/overlay-switch/device.yaml

```yaml
# A TEST FIXTURE, not a product: the overlay fixture (spec/tests/fixtures/
# overlay-example) with its supplies swapped for a new vendor PSU the proposal
# brings, example/psu-650w@1 (#1953). No document describes it.
format: 1
kind: device
name: overlay-switch
version: 0.1.0
maturity: modelled
manufacturer: Example
model: OVERLAY-SWITCH
portfolio:
  line: Overlay Fixture Series
description: >-
  A made-up 1RU four-port 10G switch that exists only as a test fixture for
  the overlay library build. It has four SFP+ cages, a management jack, a
  console jack, a system lamp, two supplies and one fan.
profile: networking
provenance:
  chassis:
    confidence: estimated
    note: >-
      estimated - test fixture, made up for the overlay tests; the size is a
      stock 1RU envelope and no document states it
  front:
    confidence: estimated
    note: >-
      estimated - test fixture, made up for the overlay tests; the layout is
      invented and no drawing exists
  rear:
    confidence: estimated
    note: >-
      estimated - test fixture, made up for the overlay tests; the bays are
      invented and no photograph exists
  power:
    confidence: estimated
    note: >-
      estimated - test fixture, made up for the overlay tests; the figure is
      invented and no datasheet states it

attrs:
  physical:
    weight-kg: 4.2
  power:
    power-max-w: 150
  platform:
    switch-silicon: Example ASIC 1
  features:
    optics-sfp-plus: 10G SFP+ SR, LR; 1G SFP SX, LX
  lifecycle:
    eol: none-announced
chassis:
  width: 440.0
  height: 43.6
  depth: 300.0
  ru: 1
  color: '#3a3d42'
  power: ac
gaps:
  - what: datasheet
    scope: [front, rear]
    reason: vendor-silent
    note: the device is a made-up test fixture, so no vendor document exists to read
    wanted: nothing; it is not a product
groups:
  sfp-plus:
    term: Port
    role: traffic
    index-origin: 1
    description: four 10G SFP+ ports
    attrs: {media: sfp-plus, speed: 10g}
  port-leds:
    term: LED
    role: indicator
    index-origin: 1
    description: one link/activity lamp above each SFP+ port
  mgmt:
    term: Port
    role: management
    index-origin: 1
    mixed: out-of-band Ethernet and the serial console
  status:
    term: LED
    role: indicator
    index-origin: 1
    description: the system lamp
  psus:
    term: PSU
    role: service
    index-origin: 1
    description: two hot-swap supplies
    attrs:
      redundancy: '1+1'
      redundancy-note: '1+1 - test fixture, invented: either supply carries the switch alone'
  cooling:
    term: Fan
    role: service
    index-origin: 1
    description: one fan module
views:
  front:
    size: {w: 440.0, h: 43.6}
    silkscreen:
      - {at: [425.0, 8.0], text: OVL-SW, font-size: 2.0, anchor: middle, fill: '#e8eaec', for: chassis}
      - {at: [27.25, 34.0], text: '1', font-size: 1.8, anchor: middle, fill: '#e8eaec', for: port-1}
      - {at: [43.75, 34.0], text: '2', font-size: 1.8, anchor: middle, fill: '#e8eaec', for: port-2}
      - {at: [60.25, 34.0], text: '3', font-size: 1.8, anchor: middle, fill: '#e8eaec', for: port-3}
      - {at: [76.75, 34.0], text: '4', font-size: 1.8, anchor: middle, fill: '#e8eaec', for: port-4}
      - {at: [387.9, 34.0], text: MGMT, font-size: 1.6, anchor: middle, fill: '#e8eaec', for: mgmt}
      - {at: [407.9, 34.0], text: CON, font-size: 1.6, anchor: middle, fill: '#e8eaec', for: console}
      - {at: [425.0, 28.0], text: SYS, font-size: 1.6, anchor: middle, fill: '#e8eaec', for: sys}
    components:
      placements:
        - {id: port-1, ref: std/sfp@1, at: [20.0, 16.0], group: sfp-plus, rel-pos: 1}
        - {id: port-2, ref: std/sfp@1, at: [36.5, 16.0], group: sfp-plus, rel-pos: 2}
        - {id: port-3, ref: std/sfp@1, at: [53.0, 16.0], group: sfp-plus, rel-pos: 3}
        - {id: port-4, ref: std/sfp@1, at: [69.5, 16.0], group: sfp-plus, rel-pos: 4}
        - {id: led-port-1, ref: common/led-dot@1, at: [26.25, 11.0], for: port-1, group: port-leds, rel-pos: 1}
        - {id: led-port-2, ref: common/led-dot@1, at: [42.75, 11.0], for: port-2, group: port-leds, rel-pos: 2}
        - {id: led-port-3, ref: common/led-dot@1, at: [59.25, 11.0], for: port-3, group: port-leds, rel-pos: 3}
        - {id: led-port-4, ref: common/led-dot@1, at: [75.75, 11.0], for: port-4, group: port-leds, rel-pos: 4}
        - {id: mgmt, ref: common/rj45-eth@1, at: [380.0, 14.0], group: mgmt, rel-pos: 1,
           attrs: {speed: 1g}}
        - {id: console, ref: std/rj45@2, at: [400.0, 14.0], group: mgmt, rel-pos: 2,
           attrs: {media: rj45-serial, role: console}}
        - {id: sys, ref: common/led-dot@1, at: [424.0, 20.0], for: chassis, attrs: {role: system}, group: status, rel-pos: 1}
  rear:
    size: {w: 440.0, h: 43.6}
    silkscreen:
      - {at: [46.75, 2.4], text: PSU 1, font-size: 1.6, anchor: middle, fill: '#e8eaec', for: psu-1}
      - {at: [126.75, 2.4], text: PSU 2, font-size: 1.6, anchor: middle, fill: '#e8eaec', for: psu-2}
      - {at: [324.3, 2.4], text: FAN, font-size: 1.6, anchor: middle, fill: '#e8eaec', for: fan-1}
    components:
      bays:
        - {id: psu-1, at: [10.0, 3.0], size: {w: 73.5, h: 40.0},
           accepts: [example/psu-650w@1], default: example/psu-650w@1, group: psus, rel-pos: 1}
        - {id: psu-2, at: [90.0, 3.0], size: {w: 73.5, h: 40.0},
           accepts: [example/psu-650w@1], default: example/psu-650w@1, group: psus, rel-pos: 2}
        - {id: fan-1, at: [300.0, 3.0], size: {w: 48.6, h: 40.0},
           accepts: [common/fan-module@1], default: common/fan-module@1, group: cooling, rel-pos: 1}
  top:
    size: {w: 440.0, h: 300.0}
    empty: >-
      looked for and not documented: a made-up test fixture, so no top view
      exists to read
  bottom:
    size: {w: 440.0, h: 300.0}
    empty: >-
      looked for and not documented: a made-up test fixture, so no underside
      view exists to read
  left:
    size: {w: 300.0, h: 43.6}
    empty: >-
      looked for and not documented: a made-up test fixture, so no side view
      exists to read
  right:
    size: {w: 300.0, h: 43.6}
    empty: >-
      looked for and not documented: a made-up test fixture, so no side view
      exists to read
configurations:
  base:
    kind: base
    description: two supplies, one fan, no transceivers fitted
```

### component box: example/psu-650w/v1/contract.yaml

```yaml
# A TEST FIXTURE, not a product: a made-up vendor PSU that a proposal brings
# with it (#1953). spec/tests/test_proposal_components_js.py lints and draws
# it with its skin and without one.
format: 1
kind: module
name: psu-650w
version: 1.0.0
class: psu
behaviour: fills
profile: networking
description: >-
  Example 650 W hot-swap supply, made up for the proposal tests: a dark face
  with a pull handle, a latch, a status lamp and a C14 inlet.
size: {w: 73.5, h: 40.0}
size-confidence: {w: estimated, h: estimated}
attrs: {power-output-w: 650, input: ac}
provenance:
  size: estimated - test fixture, the CRPS 1U face; no document states it
  power: estimated - test fixture, invented; no datasheet states it
elements:
  latch: {at: [65.0, 1.5], size: [7.0, 6.0], class: latch}
  handle: {at: [1.0, 17.5], size: [40.0, 5.0], class: handle}
  status-led:
    at: [66.5, 30.0]
    size: [3.0, 3.0]
    class: led
    states: ['off', {name: ok, color: '#22c55e'}, {name: fault, color: '#eab308'}]
parts:
  - {ref: std/c14-inlet@1, id: inlet, at: [42.0, 10.0], rotate: 90}
skins: [default]
```

### skin box: example/psu-650w/v1/skins/default.svg (optional)

```svg
<svg xmlns="http://www.w3.org/2000/svg" width="73.5mm" height="40mm" viewBox="0 0 73.5 40">
  <rect id="body" x="0" y="0" width="73.5" height="40" rx="0.6" fill="#24282c" stroke="#0d0f11" stroke-width="0.4"/>
  <rect id="handle" x="1" y="17.5" width="40" height="5" rx="0.5" fill="#17191c"/>
  <rect id="latch" x="65" y="1.5" width="7" height="6" rx="0.8" fill="#2f6fb2"/>
  <circle id="status-led" cx="68" cy="31.5" r="1.5" fill="var(--led-color, #3a3f44)"/>
</svg>
```

Tell me what the checker says.
