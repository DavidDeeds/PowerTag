# Schneider Electric PowerTag for Zigbee2MQTT

**Version 2.0.0** · Read-only Green Power converters for Home Assistant

| PowerTag | Converter | Firmware observed | Measurements |
| --- | --- | --- | --- |
| <img src="assets/images/A9MEM1560.png" width="48" alt="F63"> F63 · 1P+N | [A9MEM1560.mjs](external_converters/A9MEM1560.mjs) | `004.002.000` | One assigned phase, signed active power, apparent power, power factor and bidirectional active energy |
| <img src="assets/images/A9MEM1580.png" width="48" alt="F160"> F160 · 3P / 3P+N | [A9MEM1580.mjs](external_converters/A9MEM1580.mjs) | `001.003.003` | Three phases and totals, neutral current, line voltages, signed active and reactive power, apparent power, power factor and 40 energy registers |

Both converters expose the serial number, the Green Power proxy that forwarded the latest accepted report, configuration values and radio diagnostics. Electrical values come from the meter. The converters apply unit scaling and preserve signs without calculating missing measurements, adding phases or estimating power factor.

[Install](#installation) · [Report timing](#when-values-arrive) · [Attribute reference](#attribute-reference) · [Phase assignment](#phase-assignment-on-the-f63) · [Four quadrants](#four-quadrants-in-home-assistant) · [Example states](#current-state-examples)

## Installation

Tested with Zigbee2MQTT 2.14.4, zigbee-herdsman 11.3.0 and zigbee-herdsman-converters 26.139.0.

1. Pair the PowerTag through a nearby Green Power capable proxy. An IKEA TRÅDFRI signal repeater is one working option. If selecting a router for **Permit join**, choose the nearby proxy. Existing paired tags can keep their pairing.
2. Open the device's **About** tab in Zigbee2MQTT. Check the physical model and copy the last eight hexadecimal digits of its IEEE address. Several PowerTags identify as `GreenPower_254`, so the address matters.
3. Download the matching file above. Replace the example `SOURCE_ID` with your own, keeping the `0x` prefix. For example, `0x00000000e1234abc` becomes `const SOURCE_ID = 0xe1234abc;`. Use one uniquely named file per meter and a different source ID in each.
4. In **Settings → Dev console → External converters**, save the edited file. Alternatively, copy it into `external_converters/` beside Zigbee2MQTT's `configuration.yaml`. Replace the old file for the same tag and move any duplicate copies outside that directory. Enable [external converters](https://www.zigbee2mqtt.io/advanced/more/external_converters.html) if disabled.
5. Restart Zigbee2MQTT and check for **converter 2.0.0** in the device description. Open **Exposes** or listen to `zigbee2mqtt/<friendly_name>`. With MQTT discovery enabled, Home Assistant receives the sensors automatically. Some diagnostic entities may need enabling.
6. Optional icons go in Home Assistant's `www/ExternalConverter/` directory. Use the matching [F63](assets/images/A9MEM1560.png) or [F160](assets/images/A9MEM1580.png) PNG without renaming it.

<details>
<summary>Example PowerTag in Zigbee2MQTT</summary>

![PowerTag device in Zigbee2MQTT](assets/images/zigbee2mqtt_PowerTag.png)

</details>

## When values arrive

A **5-second communication period** sets the reporting pace. Each Green Power notification carries a group of attributes. Some groups recur frequently, others rotate much more slowly, and the same value can appear repeatedly. A complete MQTT state combines the most recent values from several reports. A new MQTT timestamp therefore does not mean every measurement is fresh.

The table shows approximate **median gaps between received reports** in a 12-hour sample with both tags set to 5 seconds. The figures include gaps in reception and are examples for these firmware versions. They are neither guarantees nor polling intervals.

| Reported value | F63 | F160 |
| --- | ---: | ---: |
| RMS voltage | 8 s | 5 s |
| Total active power | 29 s | 6 s |
| Total apparent power | 29 s | 11 s |
| Total reactive power | — | 16 s |
| Total power factor | 14 s | 11 s |
| Imported / exported active energy | 49 s / 70 s | 150 s / 191 s |
| Temperature and device radio diagnostics | 50 s | 131 s |
| Firmware | 8 min 24 s | 59 s |
| Serial number | 15 min 18 s | 24 min 16 s |
| Communication period and network search code | 15 min 51 s | 24 min 13 s |

There is **no fixed full-state cycle**. In this sample, the longest gap between F160 serial reports exceeded 72 minutes. If live power is updating but identity fields are blank after a restart, allow more time. To check freshness, look for received Green Power notifications containing the specific cluster and attribute. If every measurement stops, check the proxy and its placement as well as the converter fingerprint. A retained state or a good last link quality alone cannot establish that reports are still arriving.

## Attribute reference

These values help identify fields you may see in your own PowerTag reports. IDs are hexadecimal. The payload column gives **attribute value bytes only**, without Zigbee headers, cluster IDs or commands. Multi-byte integers are little-endian.

| Setting | Cluster / attribute | Type | Example payload | Interpretation |
| --- | --- | --- | --- | --- |
| Communication period | `FF15 / 0000` | uint16 `21` | `05 00` | 5 seconds |
| Communication period | `FF15 / 0000` | uint16 `21` | `0A 00` | 10 seconds |
| Communication period | `FF15 / 0000` | uint16 `21` | `0F 00` | 15 seconds |
| F63 phase A (L1) | `0B04 / 4E10` | enum8 `30` | `00` | A register family |
| F63 phase B (L2) | `0B04 / 4E10` | enum8 `30` | `01` | B register family |
| F63 phase C (L3) | `0B04 / 4E10` | enum8 `30` | `02` | C register family |

A longer [communication period](https://www.se.com/au/en/faqs/FA402508/) reduces wireless traffic at the cost of slower updates. The table gives observed examples, not an exhaustive list of supported settings.

### Read-only operation and energy resets

There are no writable exposes or `/set` commands. In [zigbee-herdsman 11.3.0](https://unpkg.com/zigbee-herdsman@11.3.0/dist/zspec/zcl/buffaloZcl.js), the Green Power frame writer leaves Write Attributes (`0xF1`) and Read Attributes (`0xF2`) unimplemented. The normal Green Power response when requested by a tag is separate from a configuration write.

Use compatible commissioning equipment for configuration. **Reset energy counters** starts a new interval on supported partial counters. Lifetime and partial registers are exposed separately. The `_resettable` names identify presumed partial registers, and the precise reset scope has not been verified on these models. No reset command or payload is provided. Use lifetime counters for long-term energy history.

### Phase assignment on the F63

An F63 measures one circuit. In a distribution board with many single-phase PowerTags, commissioning each tag against its installed phase lets you group circuits by L1, L2 or L3. For example, a tag on a phase B circuit can report its measurements under the B register family. Assignment changes the register labels. It does not move the circuit electrically.

| F63 phase | RMS V / RMS A / active W · `0B04` | Import / partial import · `0702` | Export / partial export · `0702` |
| --- | --- | --- | --- |
| A | `0505` / `0508` / `050B` | `410C` / `410D` | `410E` / `410F` |
| B | `0905` / `0908` / `090B` | `420C` / `420D` | `420E` / `420F` |
| C | `0A05` / `0A08` / `0A0B` | `430C` / `430D` | `430E` / `430F` |

Use `voltage`, `current`, `power_phase`, `energy_phase`, `produced_energy_phase` and their applicable `_resettable_phase` equivalents for dashboards. These keys follow the assigned pole. The converter recognises the register family before the explicit phase setting arrives. Legacy `_phase_a` keys become unavailable on B or C. After reassignment allow each group to refresh. Counter continuity through reassignment is unverified.

The **F160** measures all three phases. Its `phase_assignment` and `phase_4e11_raw` expose the numeric values of `0B04/4E10` and `0B04/4E11`. The F63 mapping is not applied to the F160. Its phase measurements retain their individual A, B and C keys.

### Identity, radio and configuration

| MQTT property | Source | How to read it |
| --- | --- | --- |
| `serial_number` | `0000/E004` | Text, including leading zeros. Redact it before sharing logs. |
| `model_id`, `firmware_version`, `hardware_version` | `0000/0005`, `E001`, `E002` | Meter identity, separate from the converter version. |
| `green_power_proxy` | Green Power notification | Last accepted proxy's label or model and hexadecimal network address. Falls back to the address alone. |
| `green_power_proxy_address` | `gppNwkAddr` | Decimal network address. Match it to `network_address` in `zigbee2mqtt/bridge/devices`. |
| `device_rssi`, `device_lqi` | `0B05/011D`, `011C` | Tag-reported RSSI in dBm and LQI. Zigbee2MQTT supplies its own `linkquality` separately. |
| `internal_temperature` (F63), `device_temperature` (F160) | `0002/0000` | Internal temperature in °C. |
| `rated_current`, `current_overload` | `FF14/0300`, `0B04/0802` | Reported rating and overload threshold in A. Neither is a live current measurement. |
| `power_factor_convention_code` | `0702/4502` | Raw `0` observed with IEC. No alternate numeric mapping confirmed. |
| `network_search_code` | `FF15/0010` | Raw `1` observed on both models. Meaning unconfirmed. |
| `configuration_0700_raw` | `FF14/0700` | Raw `1` on the example F63 and `0` on the F160. Meaning unconfirmed. |
| `basic_e200_raw` | `0000/E200` | Raw `0` observed. Meaning unconfirmed. |
| `diagnostic_4000_raw` | `0B05/4000` | Unknown units. Do not interpret it as a packet loss percentage. |

A tag can reach the coordinator through several proxies. The proxy field identifies the forwarder of the last accepted measurement, not a permanent parent. To display a local name, add a lower-case IEEE address and label to `proxyLabels`, for example `{'0x0011223344556677': 'Board repeater'}`. The lookup uses the local device table. Keep labels and real identifiers out of public copies.

## Four quadrants in Home Assistant

With **A9MEM1580 v2.0.0** you can build a real-time four-quadrant chart in Home Assistant using native active power **P** in watts on the horizontal axis and reactive power **Q** in var on the vertical axis. Plot `power` against `reactive_power` for the total. Pair `power_phase_a` with `reactive_power_phase_a` and repeat for B and C. P and Q can arrive in separate reports, so nearby points may combine different sample times. The chart is a dashboard example and is not installed by the converter.

![Home Assistant chart of total and phase A, B and C power. Import is right, export is left, positive reactive power is up and negative reactive power is down.](assets/images/powertag-four-quadrant.webp)

In this example the total is **+1,387 W and −828 var**, placing it in Q4. It is importing active power. The sign of the power factor depends on the selected convention.

| Quadrant | Active power P | Reactive power Q | IEC PF sign | IEEE PF sign |
| --- | --- | --- | --- | --- |
| Q1 · upper right | + import | + | + | − lagging |
| Q2 · upper left | − export | + | − | + leading |
| Q3 · lower left | − export | − | − | − lagging |
| Q4 · lower right | + import | − | + | + leading |

**IEC** uses the direction of active power for the sign. This is useful for import and solar export monitoring, for example in Australian or European installations using IEC metering conventions. **IEEE** distinguishes leading from lagging power factor, useful for reactive compensation and North American systems that specify this convention. Check the actual meter and site requirements. Geography alone does not determine the setting.

The table follows [Schneider Electric's power factor sign conventions](https://productinfo.se.com/pm5300/viewer?docidentity=PowerFactorSignConvention-3F27E08A&extension=xml&lang=en). The converters pass through the reported signed PF divided by 100. They do not switch conventions or derive PF from watts and VA. An unavailable signed byte (`0x80`) appears as `null`. Use P and Q directly to locate a point. A PF sign alone cannot identify a quadrant.

## Current state examples

These examples combine Zigbee2MQTT states with values from earlier reports for the same tags. Individual fields can have different timestamps. Serial numbers and proxy identifiers are fictional. `linkquality` is supplied by Zigbee2MQTT.

### A9MEM1560 · F63

The example shows a phase A solar circuit. Negative power indicates export in this installation. The existing `produced_energy` name is retained for exported kWh.

<details>
<summary>Current state example · A9MEM1560</summary>

```json
{
  "ac_frequency": 50,
  "basic_e200_raw": 0,
  "communication_period": 5,
  "configuration_0700_raw": 1,
  "current": 4.61,
  "current_overload": 63,
  "current_phase_a": 4.61,
  "device_lqi": 255,
  "device_rssi": -81,
  "diagnostic_4000_raw": 77,
  "energy": 1.65,
  "energy_phase": 1.649,
  "energy_phase_a": 1.649,
  "energy_resettable": 1.649,
  "energy_resettable_phase": 1.649,
  "firmware_version": "004.002.000",
  "green_power_proxy": "Board repeater 1 (0x1231)",
  "green_power_proxy_address": 4657,
  "hardware_version": "001.000.001",
  "internal_temperature": 29,
  "linkquality": 159,
  "manufacturer_name": "Schneider Electric",
  "manufacturer_url": "https://www.se.com",
  "model_id": "A9MEM1560",
  "network_search_code": 1,
  "phase_assignment": "A",
  "power": -1143,
  "power_apparent": 1147,
  "power_factor": -1,
  "power_factor_convention_code": 0,
  "power_phase": -1143,
  "power_phase_a": -1143,
  "produced_energy": 3486.432,
  "produced_energy_phase": 3486.432,
  "produced_energy_phase_a": 3486.432,
  "produced_energy_resettable": 3486.482,
  "produced_energy_resettable_phase": 3486.482,
  "product_id": 17206,
  "product_name": "A9 F63 1P+N",
  "product_range": "Acti9 PowerTag",
  "product_type": "Power Meter",
  "rated_current": 63,
  "serial_number": "000000000000063",
  "voltage": 243.9,
  "voltage_phase_a": 243.9
}
```

</details>

### A9MEM1580 · F160

The F160 uses `energy_export` for exported kWh. Meter totals and per-phase counters are independent registers. Simultaneous import and export on different phases can produce a different meter total from the sum of the directional phase counters.

<details>
<summary>Current state example · A9MEM1580</summary>

```json
{
  "ac_frequency": 50,
  "apparent_energy": 15405.557,
  "apparent_energy_phase_a": 4457.751,
  "apparent_energy_phase_b": 4429.499,
  "apparent_energy_phase_c": 6518.306,
  "apparent_energy_resettable": 105.406,
  "apparent_energy_resettable_phase_a": 26.421,
  "apparent_energy_resettable_phase_b": 25.432,
  "apparent_energy_resettable_phase_c": 53.553,
  "basic_e200_raw": 0,
  "communication_period": 5,
  "configuration_0700_raw": 0,
  "current_neutral": 4.16,
  "current_overload": 160,
  "current_phase_a": 1.6,
  "current_phase_b": 2.25,
  "current_phase_c": 3.76,
  "device_lqi": 255,
  "device_rssi": -84,
  "device_temperature": 34,
  "diagnostic_4000_raw": 92,
  "energy": 9378.48,
  "energy_export": 1423.057,
  "energy_export_phase_a": 0,
  "energy_export_phase_b": 0,
  "energy_export_phase_c": 2299.034,
  "energy_export_resettable": 13.726,
  "energy_export_resettable_phase_a": 0,
  "energy_export_resettable_phase_b": 0,
  "energy_export_resettable_phase_c": 27.55,
  "energy_phase_a": 4067.394,
  "energy_phase_b": 3780.024,
  "energy_phase_c": 2407.037,
  "energy_resettable": 38.528,
  "energy_resettable_phase_a": 23.252,
  "energy_resettable_phase_b": 19.532,
  "energy_resettable_phase_c": 9.57,
  "firmware_version": "001.003.003",
  "green_power_proxy": "Board repeater 2 (0x1232)",
  "green_power_proxy_address": 4658,
  "hardware_version": "001.002.000",
  "linkquality": 168,
  "manufacturer_name": "Schneider Electric",
  "manufacturer_url": "https://www.se.com",
  "model_id": "A9MEM1580",
  "network_search_code": 1,
  "phase_4e11_raw": 1,
  "phase_assignment": 0,
  "power": 1252,
  "power_apparent": 1852,
  "power_apparent_phase_a": 364,
  "power_apparent_phase_b": 572,
  "power_apparent_phase_c": 915,
  "power_factor": 0.7,
  "power_factor_convention_code": 0,
  "power_factor_phase_a": 0.89,
  "power_factor_phase_b": 0.85,
  "power_factor_phase_c": 0.52,
  "power_phase_a": 326,
  "power_phase_b": 449,
  "power_phase_c": 477,
  "product_id": 17980,
  "product_name": "F160 3P 3P+N",
  "product_range": "PowerTag",
  "product_type": "Power Meter",
  "rated_current": 160,
  "reactive_energy_in": 0.078,
  "reactive_energy_in_phase_a": 35.462,
  "reactive_energy_in_phase_b": 0.628,
  "reactive_energy_in_phase_c": 0.006,
  "reactive_energy_in_resettable": 0,
  "reactive_energy_in_resettable_phase_a": 0.099,
  "reactive_energy_in_resettable_phase_b": 0.002,
  "reactive_energy_in_resettable_phase_c": 0,
  "reactive_energy_out": 5313.36,
  "reactive_energy_out_phase_a": 794.814,
  "reactive_energy_out_phase_b": 1337.761,
  "reactive_energy_out_phase_c": 3216.802,
  "reactive_energy_out_resettable": 45.014,
  "reactive_energy_out_resettable_phase_a": 6.56,
  "reactive_energy_out_resettable_phase_b": 10.726,
  "reactive_energy_out_resettable_phase_c": 27.829,
  "reactive_power": -816,
  "reactive_power_phase_a": -135,
  "reactive_power_phase_b": -159,
  "reactive_power_phase_c": -522,
  "serial_number": "000000000000160",
  "voltage_phase_a": 242.9,
  "voltage_phase_ab": 419.4,
  "voltage_phase_b": 243,
  "voltage_phase_bc": 423,
  "voltage_phase_c": 243.3,
  "voltage_phase_ca": 420.1
}
```

</details>

[MIT licence](LICENSE)
