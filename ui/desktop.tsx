import { useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import * as Tabs from "@radix-ui/react-tabs";
import {
  ArrowDownToLine,
  History,
  Settings,
  FolderOpen,
  Pause,
  Play,
  X,
  File,
  Inbox,
  Wifi,
  ChevronRight,
  SunMoon,
} from "lucide-react";
import { words as w, bytes } from "./common";
const api = (window as any).go.main.App;
let url = "",
  qr = "",
  timer: number;
function Desktop() {
  const [view, set] = useState<any>({ Tasks: [] }),
    [nets, network] = useState<any[]>([]),
    [error, err] = useState(""),
    [mode, theme] = useState(localStorage.mode || "auto");
  async function refresh() {
    clearTimeout(timer);
    let v = await api.View(url);
    url = v.URL;
    qr = v.QR || qr;
    set(v);
    clearTimeout(timer);
    timer = window.setTimeout(
      refresh,
      v.Tasks.some((t: any) => t.State == "sending")
        ? 1000
        : Math.max(
            500,
            Math.min(
              60000,
              v.Host ? v.Expires * 1000 - Date.now() + 100 : 60000,
            ),
          ),
    );
  }
  async function run(p: Promise<any>) {
    err("");
    try {
      await p;
    } catch (e) {
      err(String(e));
    }
    await refresh();
  }
  useEffect(() => {
    (window as any).runtime.EventsOn("tasks", refresh);
    networkList();
    run(api.Listen(""));
  }, []);
  function networkList() {
    api.Networks().then(network);
  }
  useEffect(() => {
    document.documentElement.dataset.mode = localStorage.mode = mode;
  }, [mode]);
  const active = view.Tasks.filter(
    (t: any) => !["done", "cancel"].includes(t.State),
  );
  const location = (
    <div className="line">
      <FolderOpen />
      <div className="flex">
        <small>保存位置 · 可用 {bytes(view.Free || 0)}</small>
        <div className="cut" title={view.Dir}>
          {view.Dir}
        </div>
      </div>
      <button onClick={() => run(api.Pick())}>更改</button>
      <button title="打开目录" onClick={() => run(api.Open("", true))}>
        <ChevronRight />
      </button>
    </div>
  );
  const status = (
    <div className="line">
      <Wifi />
      <div className="flex">
        <b>{view.Host ? "正在接收" : "接收已停止"}</b>
        <small>{view.Host || "开启服务后可配对"}</small>
      </div>
      <button onClick={() => run(api.Listen(view.Host ? "off" : ""))}>
        {view.Host ? "停止接收" : "启动接收"}
      </button>
    </div>
  );
  function queue(tasks: any[], history = false) {
    return (
      <>
        <h3>
          {history ? "传输记录" : w.queue}{" "}
          <small style={{ display: "inline" }}>{tasks.length}</small>
        </h3>
        {!tasks.length && (
          <div className="empty">
            <Inbox size={35} />
            {w.empty}
            {!history && "，扫码发送第一份文件吧"}
          </div>
        )}
        {tasks.map((t) => {
          let done = t.State == "done",
            pause = ["paused", "space", "error", "wait"].includes(t.State);
          return (
            <div key={t.ID} className="line">
              <File />
              <div className="flex">
                <div className="cut" title={t.Final || t.Name}>
                  {done ? t.Final.split(/[\\/]/).pop() : t.Name}
                </div>
                {!history && <progress value={t.Offset} max={t.Size || 1} />}
                <small>
                  {w[t.State]} ·{" "}
                  {history
                    ? new Date(t.Updated).toLocaleString()
                    : bytes(t.Offset) + " /"}{" "}
                  {bytes(t.Size)}{" "}
                  {t.Speed > 0 && !history
                    ? " · " +
                      bytes(t.Speed) +
                      "/s · 约 " +
                      Math.ceil((t.Size - t.Offset) / t.Speed) +
                      " 秒"
                    : ""}
                </small>
              </div>
              {done ? (
                <>
                  <button onClick={() => run(api.Open(t.ID, false))}>
                    打开文件
                  </button>
                  <button
                    title="打开目录"
                    onClick={() => run(api.Open(t.ID, true))}
                  >
                    <FolderOpen />
                  </button>
                </>
              ) : (
                !history && (
                  <>
                    <button
                      title={pause ? w.resume : w.pause}
                      onClick={() =>
                        run(api.Action(t.ID, pause ? "resume" : "pause"))
                      }
                    >
                      {pause ? <Play /> : <Pause />}
                    </button>
                    <button
                      title={w.stop}
                      onClick={() => run(api.Action(t.ID, "cancel"))}
                    >
                      <X />
                    </button>
                  </>
                )
              )}
            </div>
          );
        })}
      </>
    );
  }
  return (
    <Tabs.Root defaultValue="接收文件">
      <header>
        <strong>
          <i>
            <ArrowDownToLine />
          </i>
          {w.title}
        </strong>
        <Tabs.List>
          {["接收文件", "传输记录", "设置"].map((v, i) => (
            <Tabs.Trigger key={v} value={v}>
              {[<ArrowDownToLine />, <History />, <Settings />][i]}
              {v}
            </Tabs.Trigger>
          ))}
        </Tabs.List>
        <small className={view.Host ? "green" : ""}>
          ●　{view.Host ? "服务在线" : "已停止"}
        </small>
      </header>
      <main>
        {error && (
          <p className="danger" onClick={() => err("")}>
            {error}
          </p>
        )}
        <Tabs.Content value="接收文件">
          <section>
            <div className="flex">
              <div className="green">LANPICK　 /　局域网直传</div>
              <h1>发送到这台电脑</h1>
              <p>
                手机连接同一网络后，扫码或在浏览器打开
                <br />
                {view.Host && <b className="address">http://{view.Host}</b>}
              </p>
              {view.Host && (
                <div className="pairline">
                  <span>连接码</span>
                  <b>{view.PIN}</b>
                </div>
              )}
              {status}
            </div>
            <div className="code">
              {view.Host ? (
                <>
                  <img src={qr} />
                  <small>
                    有效至 {new Date(view.Expires * 1000).toLocaleTimeString()}{" "}
                    · 自动更新
                  </small>
                </>
              ) : (
                <Inbox size={80} />
              )}
            </div>
          </section>
          {location}
          {queue([
            ...active,
            ...view.Tasks.filter((t: any) => t.State == "done").slice(0, 3),
          ])}
        </Tabs.Content>
        <Tabs.Content value="传输记录">{queue(view.Tasks, true)}</Tabs.Content>
        <Tabs.Content value="设置">
          <h2>接收设置</h2>
          {status}
          {location}
          <div className="line">
            <Wifi />
            <div className="flex">
              网络接口<small>切换后请重新配对</small>
            </div>
            <select
              value={view.Host?.split(":")[0] || ""}
              onFocus={networkList}
              onChange={(e) => run(api.Listen(e.target.value))}
            >
              <option disabled value="">
                选择接口
              </option>
              {nets.map((n) => (
                <option value={n.IP} key={n.IP}>
                  {n.Name} · {n.IP}
                </option>
              ))}
            </select>
          </div>
          <div className="line">
            <SunMoon />
            <div className="flex">外观</div>
            <select value={mode} onChange={(e) => theme(e.target.value)}>
              <option value="auto">跟随系统</option>
              <option value="light">浅色</option>
              <option value="dark">深色</option>
            </select>
          </div>
          <div className="line">
            <div className="flex">
              清理未完成的文件<small>将取消全部未完成任务并删除临时文件</small>
            </div>
            <button
              disabled={!active.length}
              onClick={() =>
                confirm("确认取消所有未完成任务？") &&
                run(
                  Promise.all(
                    active.map((t: any) => api.Action(t.ID, "cancel")),
                  ),
                )
              }
            >
              清理
            </button>
          </div>
          <p>{w.safe} 停止服务会撤销手机授权。</p>
        </Tabs.Content>
      </main>
    </Tabs.Root>
  );
}
createRoot(document.getElementById("root")!).render(<Desktop />);
