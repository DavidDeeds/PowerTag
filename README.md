# PowerTag

External converters and image assets for Schneider Electric PowerTag wireless energy sensors used with Home Assistant and Zigbee2MQTT.

Initial public release of:

- `A9MEM1560`

Ongoing revised releases of:

- `A9MEM1580`

## 1. Repository Layout

```text
PowerTag/
|-- README.md
|-- LICENSE
|-- external_converters/
|   |-- A9MEM1560.mjs
|   `-- A9MEM1580.mjs
`-- assets/
    `-- images/
        |-- zigbee2mqtt_PowerTag.png
        |-- A9MEM1560.png
        `-- A9MEM1580.png
```

## 2. Supported Devices

![PowerTag example](assets/images/zigbee2mqtt_PowerTag.png)

- `A9MEM1560` - single-phase PowerTag
- `A9MEM1580` - 3-phase PowerTag

Per-device icons included in this repo:

![A9MEM1560 icon](assets/images/A9MEM1560.png)
![A9MEM1580 icon](assets/images/A9MEM1580.png)

Important matching note:

- These converters currently match conservatively against `GreenPower_254` plus a specific device identifier.
- Before using `A9MEM1560.mjs`, replace the placeholder `0x00000000e1234abc` with your own device IEEE Address.
- Before using `A9MEM1580.mjs`, replace the placeholder `SOURCE_ID` value `0xe1234abc` with your own PowerTag source ID. This is the last 8 hex digits of the IEEE Address.
- In Zigbee2MQTT, you can usually find the IEEE Address on the device `About` page.

On Windows, `Ctrl+H` is the quickest way to replace the placeholder in Cursor or VS Code.

## 3. Quick Install

### Option A: File-based install

1. Choose the correct converter:
   - `external_converters/A9MEM1560.mjs`
   - `external_converters/A9MEM1580.mjs`
2. Open the file and replace the placeholder identifier with your own device value:
   - `A9MEM1560.mjs`: replace `0x00000000e1234abc` with your own PowerTag IEEE Address
   - `A9MEM1580.mjs`: replace `0xe1234abc` in `SOURCE_ID` with your own PowerTag source ID
3. Copy the converter into Zigbee2MQTT's `external_converters` folder beside its `configuration.yaml`.
4. Copy the matching icon into Home Assistant's `www/ExternalConverter/` folder if you want the local icon path to work.
5. Restart Zigbee2MQTT.

Example PowerShell commands from the repository root:

```powershell
Copy-Item ".\external_converters\A9MEM1560.mjs" "C:\path\to\zigbee2mqtt\external_converters\A9MEM1560.mjs"
Copy-Item ".\assets\images\A9MEM1560.png" "C:\path\to\home-assistant\www\ExternalConverter\A9MEM1560.png"
```

Replace the destination paths with your own paths. If you are installing `A9MEM1580`, use the matching filenames instead.

### Option B: Zigbee2MQTT Dev Console

1. Open `Zigbee2MQTT -> Settings -> Dev console -> External Converters`.
2. Select `Create new converter`.
3. Use the filename:
   - `A9MEM1560.mjs`
   - `A9MEM1580.mjs`
4. Before saving, replace the placeholder identifier in the code:
   - `A9MEM1560.mjs`: replace `0x00000000e1234abc` with your own PowerTag IEEE Address
   - `A9MEM1580.mjs`: replace `0xe1234abc` in `SOURCE_ID` with your own PowerTag source ID
5. Paste the full converter code and save it.

Useful Windows shortcuts here:

- `Ctrl+A` to select all converter code
- `Ctrl+C` to copy
- `Ctrl+V` to paste
- `Ctrl+H` to replace the placeholder IEEE value

## 4. Initial Pairing Notes

- To initially connect the PowerTag to Home Assistant, use an Ikea `TRADFRI` range extender nearby.
- When you perform `Permit join` in Home Assistant, make sure only that device is selected and nearby to the PowerTag.
- This matters because it supports the Zigbee Green Power join process used by the PowerTag.

## 5. Reporting Behavior

- PowerTags typically send updates about every 5 seconds.
- They usually send changed values only rather than a full payload every time.
- It is normal for successive messages to contain only the attributes that changed.

## 6. Troubleshooting

### No data after pairing

- Re-check that the correct converter file was used for the device.
- Re-check that the placeholder identifier was replaced with your own device value.
- Re-run pairing with the Ikea `TRADFRI` range extender as the nearby selected device during `Permit join`.

### Data stops even with decent linkquality

- A PowerTag can still stop reporting even when `linkquality` is above `100`.
- If updates stop completely, install a Zigbee repeater closer to the PowerTag.
- The preferred fix is to keep that repeater much closer permanently.

### Icon not showing in Home Assistant

- These converters use the local icon paths:
  - `/local/ExternalConverter/A9MEM1560.png`
  - `/local/ExternalConverter/A9MEM1580.png`
- Make sure the PNG files are copied into Home Assistant `www/ExternalConverter/`.

## 7. Device Notes

### A9MEM1560

![A9MEM1560](assets/images/A9MEM1560.png)

Notes:

- Model exposed by the converter: `A9MEM1560`
- Zigbee interviewed model commonly appears as `GreenPower_254`
- `power_factor` is exposed, but the current sample below still shows `null`

Current state example:

```json
{
    "ac_frequency": 50.1,
    "current_phase_a": 0,
    "energy": 0.1,
    "energy_phase_a": 0.1,
    "firmware_version": "004.002.000",
    "linkquality": 120,
    "model_id": "A9MEM1560",
    "power": 0,
    "power_apparent": 0,
    "power_factor": null,
    "power_phase_a": 0,
    "produced_energy": 29.883,
    "produced_energy_phase_a": 29.883,
    "voltage_phase_a": 232.5
}
```

### A9MEM1580

![A9MEM1580](assets/images/A9MEM1580.png)

Notes:

- Model exposed by the converter: `A9MEM1580`
- Zigbee interviewed model commonly appears as `GreenPower_254`

Current state example:

```json
{
    "ac_frequency": 50,
    "apparent_energy": 15387.751,
    "apparent_energy_phase_a": 4452.308,
    "apparent_energy_phase_b": 4424.903,
    "apparent_energy_phase_c": 6510.539,
    "apparent_energy_resettable": 87.661,
    "apparent_energy_resettable_phase_a": 21.002,
    "apparent_energy_resettable_phase_b": 20.855,
    "apparent_energy_resettable_phase_c": 45.804,
    "current_neutral": 8.01,
    "current_phase_a": 0.57,
    "current_phase_b": 1.42,
    "current_phase_c": 7.17,
    "device_lqi": 255,
    "device_rssi": -82,
    "device_temperature": 29,
    "energy": 9372.71,
    "energy_export": 1421.738,
    "energy_export_phase_a": 0,
    "energy_export_phase_b": 0,
    "energy_export_phase_c": 2294.034,
    "energy_export_resettable": 12.531,
    "energy_export_resettable_phase_a": 0,
    "energy_export_resettable_phase_b": 0,
    "energy_export_resettable_phase_c": 22.694,
    "energy_phase_a": 4062.216,
    "energy_phase_b": 3776.078,
    "energy_phase_c": 2406.718,
    "energy_resettable": 32.918,
    "energy_resettable_phase_a": 18.119,
    "energy_resettable_phase_b": 15.641,
    "energy_resettable_phase_c": 9.314,
    "firmware_version": "001.003.003",
    "hardware_version": "001.002.000",
    "linkquality": 172,
    "manufacturer_name": "Schneider Electric",
    "manufacturer_url": "https://www.se.com",
    "model_id": "A9MEM1580",
    "power": -1452,
    "power_apparent": 2259,
    "power_apparent_phase_a": 124,
    "power_apparent_phase_b": 321,
    "power_apparent_phase_c": 1814,
    "power_factor": -0.64,
    "power_factor_phase_a": 0.24,
    "power_factor_phase_b": 0.62,
    "power_factor_phase_c": -0.93,
    "power_phase_a": 29,
    "power_phase_b": 200,
    "power_phase_c": -1681,
    "reactive_energy_in": 0.078,
    "reactive_energy_in_phase_a": 35.462,
    "reactive_energy_in_phase_b": 0.627,
    "reactive_energy_in_phase_c": 0.006,
    "reactive_energy_in_resettable": 0,
    "reactive_energy_in_resettable_phase_a": 0.099,
    "reactive_energy_in_resettable_phase_b": 0.001,
    "reactive_energy_in_resettable_phase_c": 0,
    "reactive_energy_out": 5307.629,
    "reactive_energy_out_phase_a": 793.95,
    "reactive_energy_out_phase_b": 1336.43,
    "reactive_energy_out_phase_c": 3213.265,
    "reactive_energy_out_resettable": 39.125,
    "reactive_energy_out_resettable_phase_a": 5.671,
    "reactive_energy_out_resettable_phase_b": 9.355,
    "reactive_energy_out_resettable_phase_c": 24.198,
    "reactive_power": -941,
    "reactive_power_phase_a": -120,
    "reactive_power_phase_b": -242,
    "reactive_power_phase_c": -579,
    "voltage_phase_a": 242.7,
    "voltage_phase_ab": 426.7,
    "voltage_phase_b": 248.8,
    "voltage_phase_bc": 430.5,
    "voltage_phase_c": 253.2,
    "voltage_phase_ca": 432.1,
    "product_id": 17980,
    "product_name": "F160 3P 3P+N",
    "product_range": "PowerTag",
    "product_type": "Power Meter"
}
```

Some of these values take a while to appear, because each transmission usually includes only the attributes that changed. A full cycle of all data being sent is typically around 12 minutes and 15 seconds.
