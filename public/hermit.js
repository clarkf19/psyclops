// Nothing leaves this page. The face tracker tries to send usage statistics to Google, so in here only this website can be reached.
// Imported before the tracker, because it must be in place first.
export const allowed = (url) => { const { protocol, origin } = new URL(url, self.location.href); return protocol === "data:" || protocol === "blob:" || origin === self.location.origin; };

const { fetch } = self;
self.fetch = (what, how) => (allowed(what?.url ?? what) ? fetch.call(self, what, how) : Promise.resolve(new Response(null, { status: 204 })));

const Request = self.XMLHttpRequest;
if (Request) self.XMLHttpRequest = class extends Request {
  open(how, url, ...rest) {
    if (!allowed(url)) throw new Error("This page doesn't talk to other websites.");
    super.open(how, url, ...rest);
  }
};
