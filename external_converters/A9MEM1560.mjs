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

const schneiderPowertag1560 = {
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

                // Confirmed from the A9MEM1560 join logs: Green Power cluster 33 -> commandFrame -> clusterID 0
                // carries the identity payload, with attrs.modelId holding the model and proprietary attr 57345
                // holding the firmware string (e.g. "004.002.000").
                if (clusterID === 0) {
                    setIfDefined(ret, 'model_id', normalizeText(firstDefined(attrs.modelId, attrs['5'])));
                    setIfDefined(ret, 'firmware_version',
                        normalizeText(firstDefined(attrs.firmwareVersion, attrs.swBuildId, attrs['57345'])));
                }

                if (clusterID === 2820) {
                    setIfDefined(ret, 'voltage_phase_a',
                        attrs.rmsVoltage !== undefined ? scaleVoltage(attrs.rmsVoltage, attrs) : undefined);

                    setIfDefined(ret, 'current_phase_a',
                        attrs.rmsCurrent !== undefined ? scaleCurrent(attrs.rmsCurrent, attrs) : undefined);

                    setIfDefined(ret, 'power',
                        attrs.totalActivePower !== undefined ? scalePower(attrs.totalActivePower, attrs) : undefined);
                    setIfDefined(ret, 'power_phase_a',
                        attrs.activePower !== undefined ? scalePower(attrs.activePower, attrs) : undefined);

                    setIfDefined(ret, 'power_apparent',
                        attrs.totalApparentPower !== undefined ? scalePower(attrs.totalApparentPower, attrs) : undefined);

                    setIfDefined(ret, 'ac_frequency',
                        attrs.acFrequency !== undefined ? scaleFrequency(attrs.acFrequency, attrs) : undefined);

                    if (attrs.powerFactor !== undefined) {
                        const pf = Number(attrs.powerFactor);
                        ret.power_factor = pf === -128 || pf === 0x80 ? null : Math.round((pf / 100) * 100) / 100;
                    }
                }

                if (clusterID === 1794) {
                    if (attrs.currentSummDelivered !== undefined) {
                        ret.energy = scaleEnergy(attrs.currentSummDelivered, attrs);
                    } else if (attrs.currentSummationDelivered !== undefined) {
                        ret.energy = scaleEnergy(attrs.currentSummationDelivered, attrs);
                    }

                    if (attrs.currentSummReceived !== undefined) {
                        ret.produced_energy = scaleEnergy(attrs.currentSummReceived, attrs);
                    } else if (attrs.currentSummationReceived !== undefined) {
                        ret.produced_energy = scaleEnergy(attrs.currentSummationReceived, attrs);
                    }

                    // The single-phase A9MEM1560 logs report the phase-A counters under multiple proprietary keys.
                    const deliveredPhaseA = firstDefined(attrs['16652'], attrs['16653'], attrs['16384']);
                    const receivedPhaseA = firstDefined(attrs['16654'], attrs['16655'], attrs['16403']);

                    if (deliveredPhaseA !== undefined) {
                        ret.energy_phase_a = scaleEnergy(deliveredPhaseA, attrs);
                    }
                    if (receivedPhaseA !== undefined) {
                        ret.produced_energy_phase_a = scaleEnergy(receivedPhaseA, attrs);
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
                // Preserve the stock behavior for raw manufacturer frames until a safe decoder is known.
                break;
        }

        if (rxAfterTx) {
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
    model: 'A9MEM1560',
    vendor: 'Schneider Electric',
    description: 'PowerTag power sensor',
    icon: '/local/ExternalConverter/A9MEM1560.png',
    fromZigbee: [schneiderPowertag1560],
    toZigbee: [],
    exposes: [
        e.power(),
        e.power_apparent(),
        e.numeric('power_phase_a', ea.STATE).withUnit('W').withDescription('Instantaneous measured power on phase A'),
        e.power_factor(),
        e.energy(),
        e.numeric('produced_energy', ea.STATE).withUnit('kWh').withDescription('Sum of produced energy'),
        e.numeric('energy_phase_a', ea.STATE).withUnit('kWh').withDescription('Sum of consumed energy on phase A'),
        e.numeric('produced_energy_phase_a', ea.STATE).withUnit('kWh').withDescription('Sum of produced energy on phase A'),
        e.ac_frequency(),
        e.numeric('voltage_phase_a', ea.STATE).withUnit('V').withDescription('Measured electrical potential value on phase A'),
        e.numeric('current_phase_a', ea.STATE).withUnit('A').withDescription('Instantaneous measured electrical current on phase A'),
        exposes.text('model_id', ea.STATE).withDescription('Model identifier reported by the Green Power payload'),
        exposes.text('firmware_version', ea.STATE).withDescription('Firmware version reported by the Green Power payload'),
    ],
};
