// The camera and the worker that watches it. Pictures never leave this page.

export class Eyes {
  onlook = () => {};
  onfail = () => {};
  loaded = 0; // how much of the eye tracker has been downloaded, from 0 to 1

  /** Starts downloading the eye tracker, which takes a while on a slow connection. */
  load() {
    this.worker = new Worker(new URL("./worker.js", import.meta.url), { type: "module" });
    this.ready = new Promise((resolve, reject) => {
      this.worker.onerror = (e) => reject(new Error(e.message || "The eye tracker could not load."));
      this.worker.onmessage = ({ data }) => {
        if (data.type === "loading") this.loaded = data.part;
        else if (data.type === "ready") resolve();
        else reject(new Error(data.error));
      };
    });
    this.ready.catch(() => {}); // reported once the camera is running
  }

  async start(video) {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error("This browser can't use a camera here.");
    if (!this.worker) this.load();
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: false, video: { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 }, facingMode: "user" },
    });
    stream.getVideoTracks()[0].addEventListener("ended", () => this.onfail("The camera stopped."));
    video.srcObject = stream;
    await video.play();
    await this.ready;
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
