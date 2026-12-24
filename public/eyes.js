// The camera and the worker that watches it. Pictures never leave this page.

export class Eyes {
  onlook = () => {};
  onfail = () => {};

  async start(video) {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error("This browser can't use a camera here.");
    this.worker = new Worker(new URL("./worker.js", import.meta.url), { type: "module" }); // loads while the camera asks for permission
    const loaded = new Promise((resolve, reject) => {
      this.worker.onerror = (e) => reject(new Error(e.message || "The eye tracker could not load."));
      this.worker.onmessage = ({ data }) => (data.type === "ready" ? resolve() : reject(new Error(data.error)));
    });
    loaded.catch(() => {}); // reported below, once the camera is running
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: false, video: { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 }, facingMode: "user" },
    });
    stream.getVideoTracks()[0].addEventListener("ended", () => this.onfail("The camera stopped."));
    video.srcObject = stream;
    await video.play();
    await loaded;
    this.worker.onerror = (e) => this.onfail(e.message || "The eye tracker stopped.");
    this.worker.onmessage = ({ data }) => this.hear(data);
    this.watch(video);
  }

  hear(data) {
    if (data.type === "look") { this.busy = false; this.onlook(data); }
    if (data.type === "learned") this.learned(data.learned);
    if (data.type === "failed") this.onfail(data.error);
  }

  watch(video) {
    video.requestVideoFrameCallback(async (now, info) => {
      this.watch(video);
      if (this.busy) return; // skip pictures rather than fall behind
      this.busy = true;
      try {
        const image = await createImageBitmap(video);
        const taken = info.captureTime; // when the camera took it, if the browser knows
        this.worker.postMessage({ type: "frame", image, t: Math.abs(now - taken) < 1000 ? taken : now }, [image]);
      } catch {
        this.busy = false;
      }
    });
  }

  learn(samples, aspect) {
    return new Promise((resolve) => {
      this.learned = resolve;
      this.worker.postMessage({ type: "learn", samples, aspect });
    });
  }
}
