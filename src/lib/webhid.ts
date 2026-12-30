import {t} from './i18n';
import type {Transport} from './protocol';

const USAGE_PAGE = 0xff60;
const USAGE = 0x61;

export const isSupported = () => 'hid' in navigator;

const isVia = (d: HIDDevice) =>
  d.collections.some((c) => c.usagePage === USAGE_PAGE && c.usage === USAGE);

/** Các bàn phím người dùng đã cấp quyền trước đó. */
export const authorizedDevices = async () => (await navigator.hid.getDevices()).filter(isVia);

/** Mở hộp thoại chọn thiết bị. Trình duyệt chỉ cho gọi khi người dùng bấm. */
export const requestDevice = async () => {
  const picked = await navigator.hid.requestDevice({
    filters: [{usagePage: USAGE_PAGE, usage: USAGE}],
  });
  return picked.find(isVia);
};

export const openDevice = async (device: HIDDevice): Promise<Transport> => {
  if (!device.opened) {
    try {
      await device.open();
    } catch {
      throw new Error(
        t(
          `Không mở được ${device.productName}. Đóng các tab VIA/Vial khác. Trên Linux, cần thêm udev rule cấp quyền hidraw (xem README).`,
          `Could not open ${device.productName}. Close other VIA/Vial tabs. On Linux you need a udev rule granting hidraw access (see the README).`,
        ),
      );
    }
  }
  return {
    send: (packet) => device.sendReport(0, packet as Uint8Array<ArrayBuffer>),
    onReport: (handler) => {
      const listener = (e: HIDInputReportEvent) =>
        handler(new Uint8Array(e.data.buffer, e.data.byteOffset, e.data.byteLength));
      device.addEventListener('inputreport', listener);
      return () => device.removeEventListener('inputreport', listener);
    },
  };
};

export const vendorProductId = (d: {vendorId: number; productId: number}) =>
  d.vendorId * 65536 + d.productId;

export const formatId = (id: number) => {
  const h = (n: number) => '0x' + n.toString(16).toUpperCase().padStart(4, '0');
  return `${h(Math.floor(id / 65536))}:${h(id % 65536)}`;
};
