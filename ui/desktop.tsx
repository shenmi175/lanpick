import { useState, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import * as Tabs from "@radix-ui/react-tabs";
import {
  ArrowDownToLine,
  ArrowUpFromLine,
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
  FileUp,
  Trash2,
  ShieldCheck,
  FileImage,
  FileText,
  FileArchive,
  FileVideo,
  CircleHelp,
} from "lucide-react";
import { words as w, bytes } from "./common";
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
  return (
    <span className="fileIcon">
      <Icon />
    </span>
  );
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
  const [tab, setTab] = useState("接收文件");
  const [refreshFailed, setRefreshFailed] = useState(false);
  const [copied, setCopied] = useState(false);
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
    setTab(next);
    window.scrollTo(0, 0);
  }
  async function listen(ip: string) {
    setStarting(true);
    try {
      await run(api.Listen(ip));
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
    runtime.OnFileDrop((_x: number, _y: number, paths: string[]) => {
      if (!paths.length) return;
      navigate("发送文件");
      run(api.DropFiles(paths));
    }, true);
    networkList();
    listen("");
  }, []);
  function networkList() {
    api.Networks().then(network);
  }
  useEffect(() => {
    document.documentElement.dataset.mode = localStorage.mode = mode;
  }, [mode]);
  const active = view.Tasks;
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
      <span className="fileIcon">
        <FolderOpen />
      </span>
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
    if (view.Online && (active.length || view.Shares?.length)) {
      setPendingNetwork(ip);
      confirmStop.current?.showModal();
    } else listen(ip);
  }
  const status = (
    <div className="service">
      <span className={view.Online ? "green" : ""}>
        {view.Online ? <Wifi /> : <WifiOff />}
        {starting ? "连接中…" : view.Online ? "服务在线" : "服务已停止"}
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
  async function copyAddress() {
    try {
      if (
        !(await (window as any).runtime.ClipboardSetText("http://" + view.Host))
      )
        throw new Error();
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      err("复制失败，请手动复制网址");
    }
  }
  const sending = tab === "发送文件";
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
            ? sending
              ? "同一局域网内，在手机网页点「下载」"
              : "连接同一局域网，在手机上选择文件发送"
            : "点击右上角「启动服务」即可重新连接"}
        </p>
        <div className="manual">
          <small>或用浏览器打开网址，输入连接码</small>
          <div className="addressRow">
            <b className="address">http://{view.Host}</b>
            <button
              disabled={!view.Online}
              onClick={copyAddress}
              aria-label="复制网址"
            >
              {copied ? <Check /> : <Copy />}
              {copied ? "已复制" : "复制网址"}
            </button>
          </div>
          <div className="pairline">
            <span>连接码</span>
            <b>{view.PIN}</b>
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
        navigate("发送文件");
        run(api.ShareFiles());
      }}
    >
      <FileUp />
      <span>
        <b>{sending ? "拖入文件发送" : "点击或拖入发送"}</b>
        <small>
          {sending ? "支持多选，所有已配对设备均可下载" : "所有配对设备可下载"}
        </small>
      </span>
      {sending && <span className="primary">选择文件</span>}
    </button>
  );
  function queue(tasks: any[], history = false) {
    return (
      <>
        <div className="listhead">
          <h3>
            {history ? "接收记录" : "接收队列"}{" "}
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
            <div key={t.ID} className="line">
              <FileIcon name={t.Final || t.Name} />
              <div className="flex">
                <div className="cut" title={t.Final || t.Name}>
                  {done ? t.Final.split(/[\\/]/).pop() : t.Name}
                </div>
                {!history && <progress value={t.Offset} max={t.Size || 1} />}
                <small>
                  {t.State === "sending" && t.Size > 0
                    ? Math.floor((t.Offset / t.Size) * 100) + "% · "
                    : ""}
                  {w[t.State]} ·{" "}
                  {history
                    ? timestamp.format(t.Updated)
                    : bytes(t.Offset) + " /"}{" "}
                  {history ? "· " : ""}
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
                      aria-label={pause ? w.resume : w.pause}
                      title={pause ? w.resume : w.pause}
                      onClick={() =>
                        run(api.Action(t.ID, pause ? "resume" : "pause"))
                      }
                    >
                      {pause ? <Play /> : <Pause />}
                    </button>
                    <button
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
          {["接收文件", "发送文件", "传输记录", "设置"].map((v, i) => {
            const count =
              i === 0 ? active.length : i === 1 ? view.Shares?.length : 0;
            const Icon = [ArrowDownToLine, ArrowUpFromLine, History, Settings][
              i
            ];
            return (
              <Tabs.Trigger key={v} value={v}>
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
          {!sending && view.Online && drop}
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
            <li>两台设备连入同一局域网，确认右上角显示「服务在线」。</li>
            <li>手机扫描二维码，或用浏览器打开网址并输入六位连接码。</li>
            <li>
              发到电脑时，在网页上选文件。发到手机时，在电脑上选文件，再到网页点「下载」。
            </li>
          </ol>
          <p>
            连不上？检查两台设备是否能互相访问，在设置里选择正确的网卡。换码不影响已连接的设备。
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
        <Tabs.Content value="接收文件">
          <div className="surface connect">
            {pairing}
            {location}
          </div>
          <div className="surface queue">
            {tab === "接收文件" && queue(active)}
            {view.Recent && (
              <button
                className="recent"
                onClick={() => run(api.Open(view.Recent.ID, true))}
              >
                <Check />
                最近收到
                <span className="flex cut">
                  {view.Recent.Final.split(/[\\/]/).pop()}
                </span>
                定位文件 <FolderOpen />
              </button>
            )}
          </div>
        </Tabs.Content>
        <Tabs.Content value="发送文件">
          {view.Online && drop}
          {pairing}
          <div className="surface queue">
            <div className="listhead">
              <h3>正在共享 · {view.Shares?.length || 0}</h3>
              {view.Shares?.length > 1 && (
                <button onClick={() => run(api.UnshareAll())}>全部撤回</button>
              )}
            </div>
            <small>
              {view.Shares?.length
                ? "撤回后无法开始新下载"
                : "选好文件后，手机网页会自动更新"}
            </small>
            {sending &&
              view.Shares?.map((file: any) => (
                <div key={file.ID} className="line">
                  <FileIcon name={file.Name} />
                  <div className="flex cut" title={file.Name}>
                    {file.Name}
                  </div>
                  {bytes(file.Size)}
                  <button onClick={() => run(api.Unshare(file.ID))}>
                    撤回
                  </button>
                </div>
              ))}
          </div>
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
                网络接口<small>切换将清空共享列表，设备需重新配对</small>
              </div>
              <select
                value={view.Host?.split(":")[0] || ""}
                onFocus={networkList}
                aria-label="网络接口"
                disabled={starting}
                onChange={(e) => requestNetwork(e.target.value)}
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
              <select
                aria-label="外观"
                value={mode}
                onChange={(e) => theme(e.target.value)}
              >
                <option value="auto">跟随系统</option>
                <option value="light">浅色</option>
                <option value="dark">深色</option>
              </select>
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
                  共 {view.Total} 条，仅清除已完成和已取消的记录，保留本地文件
                </small>
              </div>
              <button
                disabled={!view.Total}
                onClick={() => dialog.current?.showModal()}
              >
                清空记录
              </button>
            </div>
            <dialog ref={dialog} aria-label="清空传输记录">
              <h3>清空传输记录？</h3>
              <p>
                将清除全部已完成和已取消的记录。已接收的文件和未完成任务都会保留。
              </p>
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
