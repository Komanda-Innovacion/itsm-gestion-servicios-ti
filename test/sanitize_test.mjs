import { JSDOM } from "jsdom";
const window = new JSDOM("").window;
import DOMPurify from "dompurify";
const purify = DOMPurify(window);
const dirty = '<img src="x" onerror="alert(1)">Hello<script>alert(2)</script>';
console.log(purify.sanitize(dirty));
