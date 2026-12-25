const { chromium } = require("playwright"),
  fs = require("fs");
(async () => {
  const b = await chromium.launch({
    executablePath: process.env.CHROME,
    args: ["--no-proxy-server"],
  });
  try {
    const p = await b.newPage({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
    });
    p.on("pageerror", (e) => console.error(e));
    p.on("response", (r) => console.log(r.status(), new URL(r.url()).pathname));
    await p.goto(process.argv[2]);
    await p
      .locator("input[type=file]")
      .first()
      .setInputFiles([
        {
          name: "海边的晚霞.jpg",
          mimeType: "image/jpeg",
          buffer: Buffer.alloc(256000, 3),
        },
        {
          name: "山间漫步.mp4",
          mimeType: "video/mp4",
          buffer: Buffer.alloc(10000000, 2),
        },
      ]);
    try {
      await p.waitForFunction(
        () =>
          document.querySelectorAll(".job small").length == 2 &&
          [...document.querySelectorAll(".job small")].every((x) =>
            x.innerText.includes("已完成"),
          ),
        null,
        { timeout: 30000 },
      );
    } finally {
      console.log(await p.locator("body").innerText());
    }
  } finally {
    await b.close();
  }
})();
