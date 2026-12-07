const { JSDOM } = require("jsdom");
const wnd = new JSDOM("").window;
const DOMPurify = require("dompurify")(wnd);
const dirty = '<img src="x" onerror="alert(1)">Hello<Script>alert(2)</Script>';
console.log(DOMPurify.sanitize(dirty));
