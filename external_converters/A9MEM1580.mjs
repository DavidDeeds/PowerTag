// Schneider Electric PowerTag Energy F160 3P / 3P+N (A9MEM1580) | external converter 2.0.0
// Set SOURCE_ID to the last eight hex digits of this tag's Zigbee2MQTT IEEE address.
// Read-only. Standard Green Power RxAfterTx replies are preserved.

import * as exposes from 'zigbee-herdsman-converters/lib/exposes';
import * as utils from 'zigbee-herdsman-converters/lib/utils';

const SOURCE_ID = 0xe1234abd;
const ieee = '0x' + SOURCE_ID.toString(16).padStart(16, '0');
const e = exposes.presets;
const state = exposes.access.STATE;
const numeric = exposes.numeric ?? e.numeric;
const textExpose = exposes.text ?? e.text;
const BASIC = 0x0000, TEMP = 0x0002, METER = 0x0702, ELEC = 0x0b04, DIAG = 0x0b05;
const fields = new Map();
const capabilities = [];

// Define aliases, decoding and the corresponding state-only expose together.
// An attribute name by itself is ambiguous, especially for powerFactor.
function field(cluster, id, aliases, property, convert, capability, diagnostic = false) {
    const entry = {property, convert};
    for (const key of [id, ...aliases]) fields.set(cluster + '/' + key, entry);
    if (diagnostic && typeof capability.withCategory === 'function') capability.withCategory('diagnostic');
    capabilities.push(capability);
}
function number(name, unit, description) {
    const cap = numeric(name, state).withDescription(description);
    return unit ? cap.withUnit(unit) : cap;
}
function asText(raw) {
    if (typeof raw !== 'string' && !Buffer.isBuffer(raw)) return;
    return raw.toString().replace(/\0+$/g, '').trim() || undefined;
}
function scaled(raw, multiplier, divisor) {
    if (!Number.isSafeInteger(raw) || !Number.isFinite(multiplier) || multiplier <= 0 ||
        !Number.isFinite(divisor) || divisor <= 0) return;
    const value = raw * multiplier / divisor;
    if (Number.isFinite(value)) return value;
}
function int8(raw) {
    if (Number.isInteger(raw) && raw >= -128 && raw <= 255) return raw > 127 ? raw - 256 : raw;
}
function factor(raw) {
    const value = int8(raw);
    if (value === undefined) return;
    // Invalid signed byte 0x80 is unknown, never a zero or a stale previous PF.
    return Math.abs(value) <= 100 ? value / 100 : null;
}
const voltage = (v, a) => scaled(v, a.acVoltageMultiplier ?? a[0x0600] ?? 1, a.acVoltageDivisor ?? a[0x0601] ?? 10);
const current = (v, a) => scaled(v, a.acCurrentMultiplier ?? a[0x0602] ?? 1, a.acCurrentDivisor ?? a[0x0603] ?? 100);
const frequency = (v, a) => scaled(v, a.acFrequencyMultiplier ?? a[0x0400] ?? 1, a.acFrequencyDivisor ?? a[0x0401] ?? 10);
function power(v, a) {
    const multiplier = a.acPowerMultiplier ?? a[0x0604] ?? 1;
    if (Number.isFinite(multiplier)) return scaled(v, 1000 * multiplier, a.powerDivisor ?? a[0x0403] ?? 1000);
}

field(ELEC, 0x0304, ['totalActivePower'], 'power', power, e.power());
field(ELEC, 0x0306, ['totalApparentPower'], 'power_apparent', power, e.power_apparent());
field(ELEC, 0x0305, ['totalReactivePower'], 'reactive_power', power, number('reactive_power', 'var', 'Total reactive power'));
field(ELEC, 0x0300, ['acFrequency'], 'ac_frequency', frequency, e.ac_frequency());
field(ELEC, 0x0303, ['neutralCurrent'], 'current_neutral', current, number('current_neutral', 'A', 'Neutral current'));
field(METER, 0x0006, ['powerFactor'], 'power_factor', factor, e.power_factor());

for (const [phase, suffix, base] of [['a', '', 0x0500], ['b', 'PhB', 0x0900], ['c', 'PhC', 0x0a00]]) {
    for (const [offset, alias, name, transform, unit, title] of [
        [0x05, 'rmsVoltage', 'voltage', voltage, 'V', 'RMS phase-to-neutral voltage'],
        [0x08, 'rmsCurrent', 'current', current, 'A', 'RMS current'],
        [0x0b, 'activePower', 'power', power, 'W', 'Active power'],
        [0x0e, 'reactivePower', 'reactive_power', power, 'var', 'Reactive power'],
        [0x0f, 'apparentPower', 'power_apparent', power, 'VA', 'Apparent power'],
        [0x10, 'powerFactor', 'power_factor', factor, '', 'Signed power factor'],
    ]) {
        const property = name + '_phase_' + phase;
        field(ELEC, base + offset, [alias + suffix], property, transform,
            number(property, unit, title + ' on phase ' + phase.toUpperCase()));
    }
}
for (const [pair, id] of [['ab', 0x4b00], ['bc', 0x4c00], ['ca', 0x4d00]]) {
    const name = 'voltage_phase_' + pair;
    field(ELEC, id, [], name, voltage, number(name, 'V', 'Line-to-line voltage ' + pair.toUpperCase()));
}

// One total and three independent phase counters per row. Phase A reactive
// addresses use 0x412x, unlike B and C. Never sum phases to recreate totals.
const counters = [
    // property, description, unit, scale attribute, total, A, B, C
    ['energy', 'Imported active', 'kWh', 0x4401, 0x0000, 0x410c, 0x420c, 0x430c],
    ['energy_export', 'Exported active', 'kWh', 0x4401, 0x0001, 0x410e, 0x420e, 0x430e],
    ['energy_resettable', 'Imported active', 'kWh', 0x4401, 0x4000, 0x410d, 0x420d, 0x430d],
    ['energy_export_resettable', 'Exported active', 'kWh', 0x4401, 0x4013, 0x410f, 0x420f, 0x430f],
    ['reactive_energy_in', 'Incoming reactive', 'kvarh', 0x4403, 0x401d, 0x4120, 0x4210, 0x4310],
    ['reactive_energy_in_resettable', 'Incoming reactive', 'kvarh', 0x4403, 0x4001, 0x4121, 0x4211, 0x4311],
    ['reactive_energy_out', 'Outgoing reactive', 'kvarh', 0x4403, 0x401e, 0x4122, 0x4212, 0x4312],
    ['reactive_energy_out_resettable', 'Outgoing reactive', 'kvarh', 0x4403, 0x4002, 0x4123, 0x4213, 0x4313],
    ['apparent_energy', 'Combined apparent', 'kVAh', 0x4405, 0x4019, 0x410b, 0x420b, 0x430b],
    ['apparent_energy_resettable', 'Combined apparent', 'kVAh', 0x4405, 0x401c, 0x4108, 0x4208, 0x4308],
];
for (const [root, label, unit, scaleId, ...ids] of counters) {
    const decode = (raw, a) => {
        // A raw Wh, varh or VAh count is scaled exactly once. Skip invalid counters.
        if (typeof raw === 'bigint' && raw >= 0n && raw < 0xffffffffffffn) raw = Number(raw);
        if (!Number.isSafeInteger(raw) || raw < 0 || raw >= 0xffffffffffff) return;
        const divisor = a.divisor ?? a[0x0302] ?? a[scaleId] ?? 1000;
        if (a[scaleId] != null && a[scaleId] !== divisor) return;
        return scaled(raw, a.multiplier ?? a[0x0301] ?? 1, divisor);
    };
    ids.forEach((id, index) => {
        const phase = ['', 'a', 'b', 'c'][index];
        const property = root + (phase ? '_phase_' + phase : '');
        const scope = phase ? 'phase ' + phase.toUpperCase() : 'meter total';
        const interval = root.endsWith('_resettable') ? 'resettable' : 'lifetime';
        const aliases = id === 0 ? ['currentSummDelivered', 'currentSummationDelivered'] :
            id === 1 ? ['currentSummReceived', 'currentSummationReceived'] : [];
        const cap = property === 'energy' ? e.energy() : number(property, unit, label + ' energy, ' + scope + ', ' + interval);
        field(METER, id, aliases, property, decode, cap);
    });
}

// These measurements originate at the PowerTag. They are independent of
// Zigbee2MQTT linkquality. Do not label the unverified 0x0B05/0x4000 as packet loss.
field(TEMP, 0, ['currentTemperature'], 'device_temperature',
    v => Number.isInteger(v) && v > -32768 && v <= 32767 ? v : undefined,
    number('device_temperature', '°C', 'Internal PowerTag temperature'), true);
field(DIAG, 0x011d, ['lastMessageRssi'], 'device_rssi', int8,
    number('device_rssi', 'dBm', 'Last message RSSI reported by the PowerTag'), true);
field(DIAG, 0x011c, ['lastMessageLqi'], 'device_lqi',
    v => Number.isInteger(v) && v >= 0 && v <= 255 ? v : undefined,
    number('device_lqi', '', 'Last message LQI reported by the PowerTag (raw)'), true);

// Preserve serial numbers and version strings exactly, including leading zeros.
for (const [id, aliases, property, title] of [
    [0x0005, ['modelId', 'modelID'], 'model_id', 'PowerTag model identifier'],
    [0xe001, ['firmwareVersion', 'swBuildId'], 'firmware_version', 'Firmware version'],
    [0xe004, ['serialNumber'], 'serial_number', 'PowerTag serial number'],
    [0xe002, [], 'hardware_version', 'Hardware revision'],
    [0xe008, [], 'product_range', 'Product range'],
    [0xe009, [], 'product_name', 'Product name'],
    [0xe00a, [], 'product_type', 'Product type'],
    [0x0004, ['manufacturerName'], 'manufacturer_name', 'Manufacturer name'],
    [0xe00b, [], 'manufacturer_url', 'Manufacturer website'],
]) {
    field(BASIC, id, aliases, property, asText, textExpose(property, state).withDescription(title), id !== 5 && id !== 0xe001);
}
field(BASIC, 0xe007, [], 'product_id', v => Number.isSafeInteger(v) ? v : undefined,
    number('product_id', '', 'Schneider product identifier'), true);
// Legacy firmware alias from the original F160 converter.
fields.set(0xff14 + '/' + 0xe001, fields.get(BASIC + '/' + 0xe001));

const unsigned = v => Number.isSafeInteger(v) && v >= 0 ? v : undefined;
// A three-phase tag reports two codes. Do not apply the F63 single-pole mapping.
field(ELEC, 0x4e10, [], 'phase_assignment', unsigned,
    number('phase_assignment', '', 'F160 phase assignment register 4E10 (raw, mapping unverified)'), true);
field(ELEC, 0x4e11, [], 'phase_4e11_raw', unsigned,
    number('phase_4e11_raw', '', 'F160 electrical register 4E11 (raw, mapping unverified)'), true);
field(0xff15, 0x0000, [], 'communication_period', v => unsigned(v) > 0 && v < 65535 ? v : undefined,
    number('communication_period', 's', 'Configured device reporting period, individual measurements may arrive less often'), true);
field(0xff14, 0x0300, [], 'rated_current', unsigned,
    number('rated_current', 'A', 'Reported current rating'), true);
field(ELEC, 0x0802, ['acCurrentOverload'], 'current_overload', current,
    number('current_overload', 'A', 'Reported AC current overload threshold'), true);
for (const [cluster, id, property, title] of [
    [METER, 0x4502, 'power_factor_convention_code', 'Raw PF convention code, 0 observed with IEC'],
    [0xff15, 0x0010, 'network_search_code', 'Network search code (raw, meaning unverified)'],
    [0xff14, 0x0700, 'configuration_0700_raw', 'Unidentified configuration value FF14/0700'],
    [BASIC, 0xe200, 'basic_e200_raw', 'Unidentified Basic value 0000/E200'],
    [DIAG, 0x4000, 'diagnostic_4000_raw', 'Unidentified device diagnostic 0B05/4000, units unknown'],
]) field(cluster, id, [], property, unsigned, number(property, '', title), true);

// Optional local labels keyed by router IEEE address, e.g. '0x0011223344556677': 'Hall repeater'.
// Resolve the short address afresh because a proxy can change or rejoin.
const proxyLabels = {};
const proxyName = textExpose('green_power_proxy', state).withDescription('Green Power proxy for the last accepted report');
const proxyAddress = number('green_power_proxy_address', '', 'Green Power proxy network address (gppNwkAddr, decimal)');
for (const cap of [proxyName, proxyAddress]) {
    if (typeof cap.withCategory === 'function') cap.withCategory('diagnostic');
    capabilities.push(cap);
}

function proxyInfo(device, addr) {
    if (!Number.isInteger(addr) || addr < 0 || addr >= 0xfff8) {
        return {green_power_proxy: null, green_power_proxy_address: null};
    }
    const hex = '0x' + addr.toString(16).toUpperCase().padStart(4, '0');
    const router = device.constructor.byNetworkAddress?.(addr);
    const label = proxyLabels[router?.ieeeAddr?.toLowerCase()] || router?.modelID;
    return {green_power_proxy: label ? label + ' (' + hex + ')' : hex, green_power_proxy_address: addr};
}

function decodeFrame(data) {
    const frame = data.commandFrame;
    const result = {};
    if (!frame || (frame.manufacturerCode != null && frame.manufacturerCode !== 0x105e)) return result;
    // Group 0xA3 by cluster before scaling. The same numeric attribute can
    // mean entirely different things in 0x0702 and 0x0b05.
    const groups = new Map();
    function add(cluster, key, raw) {
        if (cluster == null || key == null || raw == null) return;
        const id = Number(cluster);
        const attr = /^0x[0-9a-f]+$/i.test(String(key)) ? Number(key) : key;
        if (!groups.has(id)) groups.set(id, Object.create(null));
        groups.get(id)[attr] = raw;
    }
    if (data.commandID === 0xa3 && Array.isArray(frame.reports)) {
        for (const r of frame.reports) if (r) add(r.clusterID, r.attribute, r.attrData);
    } else if ((data.commandID === 0xa1 || data.commandID === 0xa0) && frame.attributes) {
        for (const [key, raw] of Object.entries(frame.attributes)) add(frame.clusterID, key, raw);
    }

    for (const [cluster, attrs] of groups) {
        for (const [key, raw] of Object.entries(attrs)) {
            const rule = fields.get(cluster + '/' + key);
            if (!rule) continue;
            const value = rule.convert(raw, attrs);
            if (value !== undefined) result[rule.property] = value;
        }
    }
    return result;
}

const powerTagF160 = {
    cluster: 'greenPower',
    type: ['commandNotification', 'commandCommissioningNotification'],
    convert: async (model, msg) => {
        if (msg.type !== 'commandNotification' || msg.device.ieeeAddr.toLowerCase() !== ieee) return;
        const data = msg.data;
        if (!data || (data.srcID != null && data.srcID !== SOURCE_ID)) return;
        const key = msg.device.ieeeAddr + '_' + data.commandID;
        if (utils.hasAlreadyProcessedMessage(msg, model, data.frameCounter, key)) return;

        const result = decodeFrame(data);
        // Keep the original Green Power RxAfterTx response, including when
        // the notification contained only attributes outside the release scope.
        if (data.options & (1 << 11)) {
            const network = await msg.device.constructor.adapter.getNetworkParameters();
            await msg.endpoint.commandResponse('greenPower', 'response', {
                options: 0,
                tempMaster: data.gppNwkAddr,
                tempMasterTx: network.channel - 11,
                srcID: data.srcID ?? SOURCE_ID,
                gpdCmd: 0xfe,
                gpdPayload: {commandID: 0xfe, buffer: Buffer.alloc(1)},
            }, {srcEndpoint: 242, disableDefaultResponse: true});
        }
        if (Object.keys(result).length) return Object.assign(result, proxyInfo(msg.device, data.gppNwkAddr));
    },
};

export default {
    fingerprint: [{modelID: 'GreenPower_254', ieeeAddr: new RegExp('^' + ieee + '$', 'i'), priority: 1000}],
    model: 'A9MEM1580',
    vendor: 'Schneider Electric',
    description: 'PowerTag Energy F160 3P / 3P+N (converter 2.0.0)',
    icon: '/local/ExternalConverter/A9MEM1580.png',
    fromZigbee: [powerTagF160],
    toZigbee: [],
    exposes: capabilities,
};
