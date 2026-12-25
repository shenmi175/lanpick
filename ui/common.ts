export const words: Record<string, string> = {
  wait: "等待发送方继续",
  sending: "传输中",
  paused: "已暂停",
  space: "磁盘空间不足",
  done: "已完成",
  cancel: "已取消",
  error: "传输失败",
  pause: "暂停",
  resume: "继续",
  retry: "重试",
  stop: "取消",
  empty: "暂无传输",
  receiveHint: "用同一局域网内的手机或电脑打开下方网址",
  pairHint: "手机可直接扫码，也可在浏览器中输入连接码",
  stopHint: "停止服务后，所有设备都需重新配对。",
  hash: "识别文件中",
  queued: "排队中",
  lost: "连接中断，正在重试",
  safe: "仅在可信局域网或组网内使用，HTTP 传输未加密。",
  title: "轻收",
  drop: "拖入一个或多个文件，或点击选择",
  release: "松开即可发送",
  skipped: "已跳过文件夹或无法读取的项目，请直接拖入文件。",
  queue: "传输队列",
};
export function bytes(n: number) {
  let i = 0;
  while (n >= 1024 && i < 4) {
    n /= 1024;
    i++;
  }
  return n.toFixed(i ? 1 : 0) + " " + ["B", "KB", "MB", "GB", "TB"][i];
}
