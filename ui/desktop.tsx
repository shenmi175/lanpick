import { useState, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import * as Tabs from "@radix-ui/react-tabs";
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  ArrowLeftRight,
  Copy,
  Download,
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
  Check,
  Power,
  Maximize2,
  WifiOff,
  RefreshCw,
  FileUp,
  Trash2,
  ShieldCheck,
  FileImage,
  FileText,
  FileArchive,
  FileVideo,
  CircleHelp,
} from "lucide-react";
import { Choice } from "./Choice";
import { words as w, bytes } from "./common";
// WebKit can expose a dragged image as a URI without the "Files" type.
// Suppress navigation for every drop, but let Wails resolve local files.
for (const type of ["dragenter", "dragover", "drop"]) {
  window.addEventListener(type, (event) => event.preventDefault(), true);
}

const clock = new Intl.DateTimeFormat("zh-CN", {
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});
const timestamp = new Intl.DateTimeFormat("zh-CN", {
  dateStyle: "short",
  timeStyle: "medium",
});
const api = (window as any).go.main.App;
let url = "",
  qr = "",
  page = 1,
  refreshing = false,
  pending = false,
  timer: number;
type Release = {
  Version: string;
  Size: number;
  Available: boolean;
  Deb: boolean;
};

function FileIcon({ name }: { name: string }) {
  const Icon = /\.(jpg|jpeg|webp|png|gif|heic)$/i.test(name)
    ? FileImage
    : /\.(mp4|mov|mkv|webm)$/i.test(name)
      ? FileVideo
      : /\.(zip|rar|7z|gz)$/i.test(name)
        ? FileArchive
        : /\.(txt|md|docx?|xlsx?|pdf)$/i.test(name)
          ? FileText
          : File;
  return <Icon />;
}

function Updates() {
  const [current, setCurrent] = useState("");
  const [release, setRelease] = useState<Release>();
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState("仅在手动检查时连接 GitHub");
  useEffect(() => {
    api.Version().then(setCurrent);
  }, []);
  async function update() {
    setBusy(release ? "正在下载并校验…" : "正在检查…");
    try {
      if (release) {
        setMessage(await api.InstallUpdate(release.Version));
        setRelease(undefined);
      } else {
        const result: Release = await api.CheckUpdate();
        if (result.Available) {
          setRelease(result);
          setMessage(
            "发现 v" +
              result.Version +
              " · " +
              bytes(result.Size) +
              (result.Deb
                ? " · 通过系统安装器更新"
                : " · 替换桌面程序，重启后生效"),
          );
        } else setMessage("已是最新版本");
      }
    } catch (e) {
      setRelease(undefined);
      setMessage(String(e));
    } finally {
      setBusy("");
    }
  }
  return (
    <div className="line updates">
      <Download />
      <div className="flex">
        轻收 {current && "v" + current}
        <small role="status">{busy || message}</small>
      </div>
      <button onClick={() => api.Releases()}>发布页</button>
      <button
        disabled={!!busy}
        className={release ? "primary" : ""}
        onClick={update}
      >
        {release ? "下载并更新" : "检查更新"}
      </button>
    </div>
  );
}

function Desktop() {
  const [tab, setTab] = useState("收发文件");
  const [refreshFailed, setRefreshFailed] = useState(false);
  const [copied, setCopied] = useState("");
  const copyTimer = useRef<number | undefined>(undefined);
  const scan = useRef<HTMLDialogElement>(null);
  const help = useRef<HTMLDialogElement>(null);
  const [pendingNetwork, setPendingNetwork] = useState("off");
  const confirmStop = useRef<HTMLDialogElement>(null);
  const [starting, setStarting] = useState(true);
  const dialog = useRef<HTMLDialogElement>(null);
  const [view, set] = useState<any>({
      Tasks: [],
      History: [],
      Total: 0,
      Page: 1,
      Pages: 1,
    }),
    [nets, network] = useState<any[]>([]),
    [error, err] = useState(""),
    [mode, theme] = useState(localStorage.mode || "auto");
  // Combine Wails events, progress polling and manual refreshes without
  // dropping the last requested page or starting parallel bridge calls.
  async function refresh() {
    clearTimeout(timer);
    if (refreshing) {
      pending = true;
      return;
    }
    refreshing = true;
    let delay = 5000;
    try {
      const requested = page;
      const v = await api.View(qr ? url : "", requested);
      if (requested !== page) return;
      page = v.Page;
      url = v.URL;
      qr = v.QR || qr;
      setRefreshFailed(false);
      set(v);
      delay = v.Tasks.some((t: any) => t.State === "sending")
        ? 1000
        : v.Online
          ? Math.max(500, Math.min(60000, v.Expires * 1000 - Date.now() + 100))
          : 60000;
    } catch {
      setRefreshFailed(true);
    } finally {
      refreshing = false;
      timer = window.setTimeout(refresh, pending ? 0 : delay);
      pending = false;
    }
  }
  function navigate(next: string) {
    if (next === "设置") networkList();
    setTab(next);
    window.scrollTo(0, 0);
  }
  async function listen(ip: string) {
    setStarting(true);
    try {
      await run(api.Listen(ip));
      if (ip !== "off") networkList();
    } finally {
      setStarting(false);
    }
  }
  async function run(p: Promise<any>) {
    err("");
    try {
      await p;
    } catch (e) {
      err(e instanceof Error ? e.message : String(e));
    }
    await refresh();
  }
  useEffect(() => {
    const runtime = (window as any).runtime;
    runtime.EventsOn("tasks", refresh);
    function outsideDrop(event: DragEvent) {
      if (
        event.target instanceof Element &&
        event.target.closest(".shareDrop:enabled")
      )
        return;
      err(
        document.querySelector(".shareDrop:enabled")
          ? "未发送文件，请将文件拖到虚线框内"
          : "请先启动服务，再拖入文件",
      );
    }
    window.addEventListener("drop", outsideDrop, true);
    runtime.OnFileDrop((_x: number, _y: number, paths: string[]) => {
      if (!paths.length) return;
      navigate("收发文件");
      run(api.DropFiles(paths));
    }, true);
    listen("");
    return () => window.removeEventListener("drop", outsideDrop, true);
  }, []);
  function networkList() {
    api.Networks().then(network);
  }
  useEffect(() => {
    document.documentElement.dataset.mode = localStorage.mode = mode;
  }, [mode]);
  const active = view.Tasks;
  const shares = view.Shares ?? [];
  const currentIP = view.Host?.split(":")[0] || "";
  const current = nets.find((n) => n.IP === currentIP);
  const overlay = current?.Overlay;
  const scope = overlay ? "同一组网" : "同一局域网";
  function changePage(next: number) {
    page = next;
    refresh();
    window.scrollTo(0, 0);
  }
  const pager = view.Pages > 1 && (
    <nav className="pager" aria-label="记录翻页">
      <button
        disabled={view.Page <= 1}
        onClick={() => changePage(view.Page - 1)}
      >
        上一页
      </button>
      <small>
        {view.Page} / {view.Pages}
      </small>
      <button
        disabled={view.Page >= view.Pages}
        onClick={() => changePage(view.Page + 1)}
      >
        下一页
      </button>
    </nav>
  );
  const location = (
    <div className="line destination">
      <FolderOpen />
      <div className="flex">
        <small>保存位置 · 可用 {bytes(view.Free || 0)}</small>
        <div className="cut" title={view.Dir}>
          {view.Dir}
        </div>
      </div>
      <button onClick={() => run(api.Pick())}>更改位置</button>
      <button title="打开目录" onClick={() => run(api.Open("", true))}>
        打开文件夹
      </button>
    </div>
  );
  function requestNetwork(ip: string) {
    if (view.Online && (active.length || shares.length)) {
      setPendingNetwork(ip);
      confirmStop.current?.showModal();
    } else listen(ip);
  }
  const status = (
    <div className="service">
      <span className={view.Online ? "green" : ""}>
        {view.Online ? <Wifi /> : <WifiOff />}
        {starting
          ? "连接中…"
          : view.Online
            ? overlay
              ? "组网在线"
              : "服务在线"
            : "服务已停止"}
      </span>
      <button
        disabled={starting}
        onClick={() => requestNetwork(view.Online ? "off" : "")}
      >
        <Power />
        {view.Online ? "停止服务" : "启动服务"}
      </button>
    </div>
  );
  const home = tab === "收发文件";
  const address = view.Host ? "http://" + view.Host : "";
  async function copyPairing(value: string, label: string) {
    if (!view.Online || !value) return;
    try {
      if (!(await (window as any).runtime.ClipboardSetText(value)))
        throw new Error();
      clearTimeout(copyTimer.current);
      setCopied(value);
      copyTimer.current = window.setTimeout(() => setCopied(""), 1800);
    } catch {
      setCopied("");
      err("复制失败，请手动复制" + label);
    }
  }
  const expiry = view.Expires ? clock.format(view.Expires * 1000) : "";
  const pairing = (
    <section className={"pairCard" + (view.Online ? "" : " offline")}>
      <div className="flex">
        <h2>
          {view.Online
            ? "手机扫码连接"
            : starting
              ? "正在启动服务…"
              : "收发服务已停止"}
        </h2>
        <p>
          {view.Online
            ? `连接${scope}，在网页上发送或下载文件`
            : "点击右上角「启动服务」即可重新连接"}
        </p>
        <div className="manual">
          <small>或用浏览器打开网址，输入连接码</small>
          <div className="addressRow">
            <b className="address">{address}</b>
            <button
              disabled={!view.Online}
              onClick={() => copyPairing(address, "网址")}
              aria-label="复制网址"
            >
              {copied === address ? <Check /> : <Copy />}
              {copied === address ? "已复制" : "复制网址"}
            </button>
          </div>
          <div className="pairline">
            <span>连接码</span>
            <button
              className="pinCopy"
              aria-label="复制连接码"
              title="点击复制六位连接码"
              disabled={!view.Online || !view.PIN}
              onClick={() => copyPairing(view.PIN, "连接码")}
            >
              <b>{view.PIN}</b>
              {copied === view.PIN ? <Check /> : <Copy />}
              <span role="status">
                {copied === view.PIN ? "已复制" : "复制"}
              </span>
            </button>
          </div>
        </div>
        {!view.Online && (
          <div className="retry">
            <button className="primary" onClick={() => navigate("设置")}>
              检查网络设置
            </button>
          </div>
        )}
      </div>
      <div className="code">
        <button
          disabled={!view.Online}
          aria-label="放大二维码"
          title="放大二维码"
          onClick={() => scan.current?.showModal()}
        >
          {view.Online && qr ? (
            <>
              <img src={qr} alt="配对二维码" />
              <Maximize2 />
            </>
          ) : (
            <WifiOff />
          )}
        </button>
        <small>{view.Online ? expiry + " 自动换码" : "暂不可配对"}</small>
      </div>
    </section>
  );
  const drop = (
    <button
      className="shareDrop"
      disabled={!view.Online}
      aria-label="选择文件"
      title="点击选择文件或拖入文件发送"
      onClick={() => {
        if (!home) navigate("收发文件");
        run(api.ShareFiles());
      }}
    >
      <FileUp />
      <span>
        <b>{home ? "拖入文件发送" : "点击或拖入发送"}</b>
        <small>
          {home ? "支持多选，所有已配对设备均可下载" : "所有配对设备可下载"}
        </small>
      </span>
      {home && <span className="primary">选择文件</span>}
    </button>
  );
  function historyStatus(t: any) {
    if (!t.Outgoing) return "接收 · " + w[t.State];
    const states: Record<string, string> = {
      shared: "等待下载",
      ended: "共享已结束",
      failed: "发送中断",
      unavailable: "原文件不可用",
      partial: "分段发送",
    };
    const count = t.SentCount ? "已发送 " + t.SentCount + " 次" : "";
    return ["发送", states[t.State], count].filter(Boolean).join(" · ");
  }
  function queue(tasks: any[], history = false) {
    return (
      <>
        <div className="listhead">
          <h3>
            {history ? "收发记录" : "接收队列"}{" "}
            <small style={{ display: "inline" }}>
              {history ? view.Total : tasks.length}
            </small>
          </h3>
          {history ? (
            pager
          ) : (
            <button className="more" onClick={() => navigate("传输记录")}>
              查看记录 <ChevronRight />
            </button>
          )}
        </div>
        {history && view.HistoryError && (
          <p role="alert">部分发送记录未能保存，请检查磁盘空间和权限。</p>
        )}
        {!tasks.length && (history || !view.Recent) && (
          <div className="empty">
            <Inbox />
            {history
              ? "暂无传输记录"
              : view.Online
                ? "等待其他设备发送文件"
                : "启动服务后即可接收文件"}
          </div>
        )}
        {tasks.map((t) => {
          let done = t.State == "done",
            pause = ["paused", "space", "error", "wait"].includes(t.State);
          return (
            <div key={t.ID} className={history ? "line" : "line transfer"}>
              {history ? (
                t.Outgoing ? (
                  <ArrowUpFromLine className="outgoing" />
                ) : (
                  <ArrowDownToLine />
                )
              ) : (
                <FileIcon name={t.Final || t.Name} />
              )}
              <div className="flex">
                <div className="cut" title={t.Final || t.Name}>
                  {done ? t.Final.split(/[\\/]/).pop() : t.Name}
                </div>
                {history ? (
                  <small>
                    {historyStatus(t)} · {timestamp.format(t.Updated)} ·{" "}
                    {bytes(t.Size)}
                  </small>
                ) : (
                  <>
                    <progress
                      aria-label={t.Name}
                      value={t.Offset}
                      max={t.Size || 1}
                    />
                    <small>
                      <span>
                        {w[t.State]}
                        {t.State === "sending" && t.Size > 0
                          ? " " + Math.floor((t.Offset / t.Size) * 100) + "%"
                          : ""}
                      </span>
                      <span>
                        {bytes(t.Offset)} / {bytes(t.Size)}
                      </span>
                      {t.Speed > 0 && (
                        <span>
                          {bytes(t.Speed)}/s · 约{" "}
                          {Math.ceil((t.Size - t.Offset) / t.Speed)} 秒
                        </span>
                      )}
                    </small>
                  </>
                )}
              </div>
              {done || t.Outgoing ? (
                <>
                  <button onClick={() => run(api.Open(t.ID, false))}>
                    打开文件
                  </button>
                  <button
                    className="iconButton"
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
                      className="iconButton"
                      aria-label={pause ? w.resume : w.pause}
                      title={pause ? w.resume : w.pause}
                      onClick={() =>
                        run(api.Action(t.ID, pause ? "resume" : "pause"))
                      }
                    >
                      {pause ? <Play /> : <Pause />}
                    </button>
                    <button
                      className="iconButton"
                      aria-label={w.stop}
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
        {history && pager}
      </>
    );
  }
  return (
    <Tabs.Root
      className="desktop"
      value={tab}
      onValueChange={navigate}
      orientation="vertical"
    >
      <aside>
        <strong>
          <i>
            <ArrowDownToLine />
          </i>
          {w.title}
        </strong>
        <Tabs.List aria-label="主要功能">
          {["收发文件", "传输记录", "设置"].map((v, i) => {
            const count = i === 0 ? active.length + shares.length : 0;
            const Icon = [ArrowLeftRight, History, Settings][i];
            return (
              <Tabs.Trigger key={v} value={v} aria-label={v}>
                <Icon />
                {v}
                {!!count && (
                  <b className="shareCount">{count > 99 ? "99+" : count}</b>
                )}
              </Tabs.Trigger>
            );
          })}
        </Tabs.List>
        <div className="shortcuts">
          {!home && view.Online && drop}
          <button className="help" onClick={() => help.current?.showModal()}>
            <CircleHelp />
            连接帮助
          </button>
        </div>
      </aside>
      <main>
        <header>
          <h1>{tab}</h1>
          {status}
        </header>
        <dialog ref={help} aria-label="连接帮助">
          <h3>如何连接另一台设备？</h3>
          <ol>
            <li>两台设备连接同一局域网，或加入同一可信组网。</li>
            <li>手机扫描二维码，或用浏览器打开网址并输入六位连接码。</li>
            <li>
              发到电脑时，在网页上选文件。发到手机时，在网页开启「自动接收」，再将文件拖进电脑的虚线框。也可以在网页逐个点「下载」。
            </li>
          </ol>
          <p>
            跨网络传输时，先在两端连接 Tailscale、ZeroTier 或
            WireGuard，再到设置中选择组网接口。确认网络策略允许访问这台电脑的
            TCP 8787 端口。
          </p>
          <small>{w.safe}</small>
          <div className="actions">
            <button
              onClick={() => {
                help.current?.close();
                navigate("设置");
              }}
            >
              网络设置
            </button>
            <button className="primary" onClick={() => help.current?.close()}>
              知道了
            </button>
          </div>
        </dialog>
        <dialog className="zoom" ref={scan} aria-label="扫码连接">
          <h3>手机扫码连接</h3>
          {view.Online && <img src={qr} alt="放大的配对二维码" />}
          <small>{expiry} 自动换码，已连接的设备不受影响</small>
          <button onClick={() => scan.current?.close()}>关闭</button>
        </dialog>
        <dialog ref={confirmStop} aria-labelledby="networkChange">
          <h3 id="networkChange">
            {pendingNetwork === "off" ? "停止收发服务？" : "切换网络接口？"}
          </h3>
          <p>传输将中断，共享列表会清空。所有设备都需要重新配对。</p>
          <div className="actions">
            <button onClick={() => confirmStop.current?.close()}>取消</button>
            <button
              className="primary"
              onClick={() => {
                confirmStop.current?.close();
                listen(pendingNetwork);
              }}
            >
              {pendingNetwork === "off" ? "确认停止" : "确认切换"}
            </button>
          </div>
        </dialog>
        {refreshFailed && (
          <div role="status" className="notice">
            暂时无法刷新传输状态，正在重试
          </div>
        )}
        {error && (
          <div role="alert" className="notice">
            {error}
            <button aria-label="关闭提示" onClick={() => err("")}>
              <X />
            </button>
          </div>
        )}
        <Tabs.Content value="收发文件">
          <div className="surface connect">
            {pairing}
            {location}
          </div>
          {drop}
          {home && (
            <div className="flows">
              <div className="surface queue">
                {queue(active)}
                {view.Recent && (
                  <button
                    className="recent"
                    onClick={() => run(api.Open(view.Recent.ID, true))}
                  >
                    <Check />
                    最近收到
                    <span className="flex cut" title={view.Recent.Final}>
                      {view.Recent.Final.split(/[\\/]/).pop()}
                    </span>
                    定位文件 <FolderOpen />
                  </button>
                )}
              </div>
              <div className="surface queue">
                <div className="listhead">
                  <h3>
                    {shares.length ? "正在共享" : "发送队列"}{" "}
                    <small style={{ display: "inline" }}>{shares.length}</small>
                  </h3>
                  {shares.length > 1 && (
                    <button
                      className="more"
                      onClick={() => run(api.UnshareAll())}
                    >
                      全部撤回
                    </button>
                  )}
                </div>
                {!shares.length && (
                  <div className="empty">
                    <FileUp />
                    在接收端网页开启「自动接收」
                  </div>
                )}
                {shares.map((file: any) => (
                  <div key={file.ID} className="line">
                    <FileIcon name={file.Name} />
                    <div className="flex">
                      <div className="cut" title={file.Name}>
                        {file.Name}
                      </div>
                      <small>
                        {bytes(file.Size)}
                        {file.SentCount
                          ? " · 已发送 " + file.SentCount + " 次"
                          : ""}
                      </small>
                    </div>
                    <button
                      title="撤回后无法开始新下载"
                      onClick={() => run(api.Unshare(file.ID))}
                    >
                      撤回
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </Tabs.Content>
        <Tabs.Content value="传输记录" className="surface queue history">
          {tab === "传输记录" && queue(view.History, true)}
        </Tabs.Content>
        <Tabs.Content value="设置" forceMount className="settings">
          <div className="surface">
            <h3>收发与外观</h3>
            {location}
            <div className="line">
              <Wifi />
              <div className="flex">
                网络接口
                <small>切换会清空共享，需重新配对</small>
              </div>
              {tab === "设置" && (
                <Choice
                  label="网络接口"
                  value={current ? currentIP : ""}
                  disabled={starting}
                  placeholder={nets.length ? "选择网络" : "未发现网络"}
                  onChange={requestNetwork}
                  groups={[false, true].map((mesh) => ({
                    title: mesh ? "已有组网 / 隧道" : "局域网",
                    options: nets
                      .filter((n) => !!n.Overlay === mesh)
                      .map((n) => ({
                        value: n.IP,
                        label: n.Name,
                        detail: n.IP,
                      })),
                  }))}
                />
              )}
              <button
                className="iconButton"
                title="刷新网络接口"
                aria-label="刷新网络接口"
                onClick={networkList}
              >
                <RefreshCw />
              </button>
            </div>
            <div className="line">
              <SunMoon />
              <div className="flex">外观</div>
              {tab === "设置" && (
                <Choice
                  compact
                  label="外观"
                  value={mode}
                  onChange={theme}
                  groups={[
                    {
                      options: [
                        { value: "auto", label: "跟随系统" },
                        { value: "light", label: "浅色" },
                        { value: "dark", label: "深色" },
                      ],
                    },
                  ]}
                />
              )}
            </div>
          </div>
          <div className="surface">
            <Updates />
          </div>
          <div className="surface">
            <h3>记录与清理</h3>
            <div className="line">
              <History />
              <div className="flex">
                传输记录
                <small>
                  共 {view.Total} 条收发记录，清空后保留文件和当前共享
                </small>
              </div>
              <button
                className="cleanup"
                disabled={!view.Total}
                onClick={() => dialog.current?.showModal()}
              >
                清空记录
              </button>
            </div>
            <dialog ref={dialog} aria-label="清空传输记录">
              <h3>清空传输记录？</h3>
              <p>将清空发送和接收记录。不会删除文件、撤回共享或中断传输。</p>
              <div className="actions">
                <button onClick={() => dialog.current?.close()}>取消</button>
                <button
                  className="primary"
                  onClick={() => {
                    dialog.current?.close();
                    page = 1;
                    run(api.ClearHistory());
                  }}
                >
                  确认清空
                </button>
              </div>
            </dialog>
            <div className="line">
              <Trash2 />
              <div className="flex">
                清理未完成的文件
                <small>将取消全部未完成任务并删除临时文件</small>
              </div>
              <button
                className="cleanup"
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
          </div>
          <small className="safety">
            <ShieldCheck />
            {w.safe} {w.stopHint}
          </small>
        </Tabs.Content>
      </main>
    </Tabs.Root>
  );
}
createRoot(document.getElementById("root")!).render(<Desktop />);
