import * as exposes from 'zigbee-herdsman-converters/lib/exposes';
import * as utils from 'zigbee-herdsman-converters/lib/utils';

const e = exposes.presets;
const ea = exposes.access;

const scalePower = (value, attrs) => {
    const multiplier = Number(attrs?.acPowerMultiplier ?? 1);
    const divisor = Number(attrs?.powerDivisor ?? 1000);
    return (Number(value) * multiplier * 1000) / divisor;
};

const scaleCurrent = (value, attrs) => {
    const divisor = Number(attrs?.acCurrentDivisor ?? 100);
    return Number(value) / divisor;
};

const scaleVoltage = (value, attrs) => {
    const multiplier = Number(attrs?.acVoltageMultiplier ?? 1);
    const divisor = Number(attrs?.acVoltageDivisor ?? 10);
    return (Number(value) * multiplier) / divisor;
};

const scaleEnergy = (value, attrs) => {
    const multiplier = Number(attrs?.multiplier ?? 1);
    const divisor = Number(attrs?.divisor ?? 1000);
    return (Number(value) * multiplier) / divisor;
};

const scaleFrequency = (value, attrs) => {
    const divisor = Number(attrs?.acFrequencyDivisor ?? 10);
    return Number(value) / divisor;
};

const firstDefined = (...values) => values.find((value) => value !== undefined && value !== null);

const normalizeText = (value) => {
    if (value === undefined || value === null) {
        return undefined;
    }

    const text = Buffer.isBuffer(value) ? value.toString('utf8') : String(value);
    const normalized = text.replace(/\0+$/g, '').trim();
    return normalized || undefined;
};

const setIfDefined = (result, key, value) => {
    if (value !== undefined && value !== null && !Number.isNaN(value)) {
        result[key] = value;
    }
};

const schneiderPowertag1580 = {
    cluster: 'greenPower',
    type: ['commandNotification', 'commandCommissioningNotification'],
    convert: async (model, msg, publish, options, meta) => {
        if (msg.type !== 'commandNotification') {
            return;
        }

        const commandID = msg.data.commandID;
        if (utils.hasAlreadyProcessedMessage(msg, model, msg.data.frameCounter, `${msg.device.ieeeAddr}_${commandID}`)) {
            return;
        }

        const rxAfterTx = Boolean(msg.data.options & (1 << 11));
        const ret = {};

        switch (commandID) {
            case 0xa1: {
                const frame = msg.data.commandFrame;
                const attrs = frame?.attributes;
                const clusterID = frame?.clusterID;

                if (!attrs || clusterID === undefined) {
                    break;
                }

                // Match the A9MEM1560 identity payload handling: cluster 0 carries model/firmware.
                if (clusterID === 0) {
                    setIfDefined(ret, 'model_id', normalizeText(firstDefined(attrs.modelId, attrs['5'])));
                    setIfDefined(ret, 'firmware_version',
                        normalizeText(firstDefined(attrs.firmwareVersion, attrs.swBuildId, attrs['57345'])));
                }

                if (clusterID === 2820) {
                    // Voltage
                    setIfDefined(ret, 'voltage_phase_a',
                        attrs.rmsVoltage !== undefined ? scaleVoltage(attrs.rmsVoltage, attrs) : undefined);
                    setIfDefined(ret, 'voltage_phase_b',
                        attrs.rmsVoltagePhB !== undefined ? scaleVoltage(attrs.rmsVoltagePhB, attrs) : undefined);
                    setIfDefined(ret, 'voltage_phase_c',
                        attrs.rmsVoltagePhC !== undefined ? scaleVoltage(attrs.rmsVoltagePhC, attrs) : undefined);

                    setIfDefined(ret, 'voltage_phase_ab',
                        attrs['19200'] !== undefined ? scaleVoltage(attrs['19200'], attrs) : undefined);
                    setIfDefined(ret, 'voltage_phase_bc',
                        attrs['19456'] !== undefined ? scaleVoltage(attrs['19456'], attrs) : undefined);
                    setIfDefined(ret, 'voltage_phase_ca',
                        attrs['19712'] !== undefined ? scaleVoltage(attrs['19712'], attrs) : undefined);

                    // Current
                    setIfDefined(ret, 'current_phase_a',
                        attrs.rmsCurrent !== undefined ? scaleCurrent(attrs.rmsCurrent, attrs) : undefined);
                    setIfDefined(ret, 'current_phase_b',
                        attrs.rmsCurrentPhB !== undefined ? scaleCurrent(attrs.rmsCurrentPhB, attrs) : undefined);
                    setIfDefined(ret, 'current_phase_c',
                        attrs.rmsCurrentPhC !== undefined ? scaleCurrent(attrs.rmsCurrentPhC, attrs) : undefined);
                    setIfDefined(ret, 'current_neutral',
                        attrs.neutralCurrent !== undefined ? scaleCurrent(attrs.neutralCurrent, attrs) : undefined);

                    // Active power
                    setIfDefined(ret, 'power',
                        attrs.totalActivePower !== undefined ? scalePower(attrs.totalActivePower, attrs) : undefined);
                    setIfDefined(ret, 'power_phase_a',
                        attrs.activePower !== undefined ? scalePower(attrs.activePower, attrs) : undefined);
                    setIfDefined(ret, 'power_phase_b',
                        attrs.activePowerPhB !== undefined ? scalePower(attrs.activePowerPhB, attrs) : undefined);
                    setIfDefined(ret, 'power_phase_c',
                        attrs.activePowerPhC !== undefined ? scalePower(attrs.activePowerPhC, attrs) : undefined);

                    // Apparent power
                    setIfDefined(ret, 'power_apparent',
                        attrs.totalApparentPower !== undefined ? scalePower(attrs.totalApparentPower, attrs) : undefined);
                    setIfDefined(ret, 'power_apparent_phase_a',
                        attrs.apparentPower !== undefined ? scalePower(attrs.apparentPower, attrs) : undefined);
                    setIfDefined(ret, 'power_apparent_phase_b',
                        attrs.apparentPowerPhB !== undefined ? scalePower(attrs.apparentPowerPhB, attrs) : undefined);
                    setIfDefined(ret, 'power_apparent_phase_c',
                        attrs.apparentPowerPhC !== undefined ? scalePower(attrs.apparentPowerPhC, attrs) : undefined);

                    // Reactive power
                    setIfDefined(ret, 'reactive_power',
                        attrs.totalReactivePower !== undefined ? scalePower(attrs.totalReactivePower, attrs) : undefined);
                    setIfDefined(ret, 'reactive_power_phase_a',
                        attrs.reactivePower !== undefined ? scalePower(attrs.reactivePower, attrs) : undefined);
                    setIfDefined(ret, 'reactive_power_phase_b',
                        attrs.reactivePowerPhB !== undefined ? scalePower(attrs.reactivePowerPhB, attrs) : undefined);
                    setIfDefined(ret, 'reactive_power_phase_c',
                        attrs.reactivePowerPhC !== undefined ? scalePower(attrs.reactivePowerPhC, attrs) : undefined);

                    // Frequency
                    setIfDefined(ret, 'ac_frequency',
                        attrs.acFrequency !== undefined ? scaleFrequency(attrs.acFrequency, attrs) : undefined);

                    // Power factor
                    if (attrs.powerFactor !== undefined) {
                        const pf = Number(attrs.powerFactor);
                        ret.power_factor = pf === -128 || pf === 0x80 ? null : Math.round((pf / 100) * 100) / 100;
                    }
                }

                if (clusterID === 1794) {
                    // Energy total
                    if (attrs.currentSummDelivered !== undefined) {
                        ret.energy = scaleEnergy(attrs.currentSummDelivered, attrs);
                    } else if (attrs.currentSummationDelivered !== undefined) {
                        ret.energy = scaleEnergy(attrs.currentSummationDelivered, attrs);
                    }

                    // Confirmed phase-energy keys from your good logs
                    if (attrs['16652'] !== undefined) {
                        ret.energy_phase_a = scaleEnergy(attrs['16652'], attrs);
                    }
                    if (attrs['16908'] !== undefined) {
                        ret.energy_phase_b = scaleEnergy(attrs['16908'], attrs);
                    }
                    if (attrs['17164'] !== undefined) {
                        ret.energy_phase_c = scaleEnergy(attrs['17164'], attrs);
                    }

                    if (attrs.powerFactor !== undefined) {
                        const pf = Number(attrs.powerFactor);
                        ret.power_factor = pf === -128 || pf === 0x80 ? null : Math.round((pf / 100) * 100) / 100;
                    }
                }

                if (clusterID === 65300) {
                    setIfDefined(ret, 'firmware_version', normalizeText(attrs['57345']));
                }

                break;
            }

            case 0xa3:
                // Upstream stock converter leaves this effectively unhandled too.
                break;
        }

        if (rxAfterTx) {
            // Preserve the stock Schneider PowerTag ACK behavior.
            const networkParameters = await msg.device.constructor.adapter.getNetworkParameters();

            await msg.endpoint.commandResponse(
                'greenPower',
                'response',
                {
                    options: 0b000,
                    tempMaster: msg.data.gppNwkAddr,
                    tempMasterTx: networkParameters.channel - 11,
                    srcID: msg.data.srcID,
                    gpdCmd: 0xfe,
                    gpdPayload: {
                        commandID: 0xfe,
                        buffer: Buffer.alloc(1),
                    },
                },
                {
                    srcEndpoint: 242,
                    disableDefaultResponse: true,
                },
            );
        }

        return Object.keys(ret).length ? ret : undefined;
    },
};

export default {
    fingerprint: [
        // Replace the placeholder IEEE address below with your own PowerTag IEEE before use.
        {modelID: 'GreenPower_254', ieeeAddr: /^0x00000000e1234abc$/i, priority: 1000},
    ],
    model: 'A9MEM1580',
    vendor: 'Schneider Electric',
    description: 'PowerTag power sensor',
    icon: '/local/ExternalConverter/A9MEM1580.png',
    fromZigbee: [schneiderPowertag1580],
    toZigbee: [],
    exposes: [
        e.power(),
        e.power_apparent(),
        e.numeric('power_phase_a', ea.STATE).withUnit('W').withDescription('Instantaneous measured power on phase A'),
        e.numeric('power_phase_b', ea.STATE).withUnit('W').withDescription('Instantaneous measured power on phase B'),
        e.numeric('power_phase_c', ea.STATE).withUnit('W').withDescription('Instantaneous measured power on phase C'),

        e.numeric('power_apparent_phase_a', ea.STATE).withUnit('VA').withDescription('Apparent power on phase A'),
        e.numeric('power_apparent_phase_b', ea.STATE).withUnit('VA').withDescription('Apparent power on phase B'),
        e.numeric('power_apparent_phase_c', ea.STATE).withUnit('VA').withDescription('Apparent power on phase C'),

        e.numeric('reactive_power', ea.STATE).withUnit('var').withDescription('Total reactive power'),
        e.numeric('reactive_power_phase_a', ea.STATE).withUnit('var').withDescription('Reactive power on phase A'),
        e.numeric('reactive_power_phase_b', ea.STATE).withUnit('var').withDescription('Reactive power on phase B'),
        e.numeric('reactive_power_phase_c', ea.STATE).withUnit('var').withDescription('Reactive power on phase C'),

        e.power_factor(),

        e.energy(),
        e.numeric('energy_phase_a', ea.STATE).withUnit('kWh').withDescription('Sum of consumed energy on phase A'),
        e.numeric('energy_phase_b', ea.STATE).withUnit('kWh').withDescription('Sum of consumed energy on phase B'),
        e.numeric('energy_phase_c', ea.STATE).withUnit('kWh').withDescription('Sum of consumed energy on phase C'),

        e.ac_frequency(),

        e.numeric('voltage_phase_a', ea.STATE).withUnit('V').withDescription('Measured electrical potential value on phase A'),
        e.numeric('voltage_phase_b', ea.STATE).withUnit('V').withDescription('Measured electrical potential value on phase B'),
        e.numeric('voltage_phase_c', ea.STATE).withUnit('V').withDescription('Measured electrical potential value on phase C'),
        e.numeric('voltage_phase_ab', ea.STATE).withUnit('V').withDescription('Measured electrical potential value between phase A and B'),
        e.numeric('voltage_phase_bc', ea.STATE).withUnit('V').withDescription('Measured electrical potential value between phase B and C'),
        e.numeric('voltage_phase_ca', ea.STATE).withUnit('V').withDescription('Measured electrical potential value between phase C and A'),

        e.numeric('current_phase_a', ea.STATE).withUnit('A').withDescription('Instantaneous measured electrical current on phase A'),
        e.numeric('current_phase_b', ea.STATE).withUnit('A').withDescription('Instantaneous measured electrical current on phase B'),
        e.numeric('current_phase_c', ea.STATE).withUnit('A').withDescription('Instantaneous measured electrical current on phase C'),
        e.numeric('current_neutral', ea.STATE).withUnit('A').withDescription('Instantaneous measured electrical current on neutral'),
        exposes.text('model_id', ea.STATE).withDescription('Model identifier reported by the Green Power payload'),
        exposes.text('firmware_version', ea.STATE).withDescription('Firmware version reported by the Green Power payload'),
    ],
};