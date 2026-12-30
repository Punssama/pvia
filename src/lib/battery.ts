import {t} from './i18n';
import type {Keyboard} from './keyboard';

/**
 * VIA không có lệnh đọc pin, và khi cắm cáp đa số bàn phím không báo pin qua USB.
 * Nguồn duy nhất trình duyệt đọc được là Battery Service chuẩn của Bluetooth.
 */
export type Battery = {
  status: 'idle' | 'connecting' | 'on' | 'lost';
  name?: string;
  level?: number;
  /** Chỉ có khi bàn phím hỗ trợ Battery Level Status (0x2BED) */
  charge?: 'charging' | 'discharging';
};

const LEVEL_STATUS = 0x2bed;

export const bluetoothSupported = () => 'bluetooth' in navigator;

/** Byte 0 là cờ, hai byte sau là Power State; bit 5-6 là trạng thái sạc. */
export const parseCharge = (v: DataView): Battery['charge'] => {
  if (v.byteLength < 3) return undefined;
  const charge = (v.getUint16(1, true) >> 5) & 3;
  return charge === 1 ? 'charging' : charge > 1 ? 'discharging' : undefined;
};

/** Mở hộp thoại chọn thiết bị Bluetooth. Trả về hàm ngắt, hoặc undefined nếu người dùng huỷ. */
export const connectBattery = async (
  update: (patch: Partial<Battery>) => void,
): Promise<(() => void) | undefined> => {
  let device: BluetoothDevice;
  try {
    // Bàn phím đã ghép đôi thường không quảng bá dịch vụ pin nên không lọc trước được
    device = await navigator.bluetooth.requestDevice({
      acceptAllDevices: true,
      optionalServices: ['battery_service'],
    });
  } catch (e) {
    if ((e as DOMException).name === 'NotFoundError') return undefined;
    throw e;
  }
  update({status: 'connecting', name: device.name, level: undefined, charge: undefined});

  let timer: ReturnType<typeof setInterval> | undefined;
  const lost = () => {
    clearInterval(timer);
    update({status: 'lost', charge: undefined});
  };
  device.addEventListener('gattserverdisconnected', lost);
  const stop = () => {
    clearInterval(timer);
    device.removeEventListener('gattserverdisconnected', lost);
    device.gatt?.disconnect();
  };

  try {
    const server = await device.gatt!.connect();
    const service = await server.getPrimaryService('battery_service').catch(() => {
      throw new Error(t(
          `${device.name ?? 'Thiết bị này'} không chia sẻ mức pin qua Bluetooth.`,
          `${device.name ?? 'This device'} does not share its battery level over Bluetooth.`,
        ));
    });
    const level = await service.getCharacteristic('battery_level');
    const read = async () => update({level: (await level.readValue()).getUint8(0)});
    await read();
    level.addEventListener('characteristicvaluechanged', () => {
      if (level.value) update({level: level.value.getUint8(0)});
    });
    await level.startNotifications().catch(() => {});

    const status = await service.getCharacteristic(LEVEL_STATUS).catch(() => undefined);
    if (status) {
      const show = () => status.value && update({charge: parseCharge(status.value)});
      status.addEventListener('characteristicvaluechanged', show);
      await status.readValue().catch(() => {});
      await status.startNotifications().catch(() => {});
    }
    timer = setInterval(() => void read().catch(() => {}), 60_000);
    update({status: 'on'});
    return stop;
  } catch (e) {
    stop();
    update({status: 'idle'});
    throw e;
  }
};

/** Tìm phím xem pin của hãng (ví dụ BAT trên CIDOO) và cách bấm tới nó. */
export const findBatteryKey = (kb: Keyboard, layers: number[][]) => {
  const index = (kb.definition.customKeycodes ?? []).findIndex((k) =>
    /batter|\bbat\b/i.test(`${k.name} ${k.title}`),
  );
  if (index < 0) return undefined;
  const code = kb.keycodes.toByte(`CUSTOM(${index})`);
  const name = kb.definition.customKeycodes![index].name;
  for (let layer = 0; layer < layers.length; layer++) {
    const at = layers[layer].indexOf(code!);
    if (at < 0) continue;
    const label = (b: number) => kb.keycodes.label(b).split('\n').pop()!;
    const hold = layers[0].find((b) => kb.keycodes.toCode(b) === `MO(${layer})`);
    return {name, layer, key: label(layers[0][at]), hold: hold && label(hold)};
  }
  return {name};
};
