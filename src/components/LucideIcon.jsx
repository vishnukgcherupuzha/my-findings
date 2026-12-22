// Lucide icons by name, so data files (tools.js, sections.js) can reference icons as plain strings.
// Works server-side in .astro files (renders static SVG) and inside React islands.
import {
  FilePen, FileImage, Images, FileArchive, FileCode, FileText, FlaskConical, Newspaper, Wrench,
  Share2, Link, Check, ThumbsUp, ThumbsDown, MessageSquare, X, Send, Mail, ArrowRight,
  Shield, ShieldCheck, Sparkles, MapPinOff, EyeOff, QrCode, Film, Image, Clapperboard, Scissors, Smartphone, Combine, Split, LayoutGrid, Type, ImagePlus, Highlighter, Eraser, Download, ListOrdered, Stamp, Lock, LockOpen, ImageMinus, Scaling, RefreshCw,
  KeyRound, FileLock, ScanEye, SquareDashed, IdCard,
  ScanText, Dices, FileKey, Link2Off, Hash, Timer, Braces,
} from "lucide-react";

const ICONS = {
  "key-round": KeyRound, "file-lock": FileLock, "scan-eye": ScanEye, "square-dashed": SquareDashed,
  "file-pen": FilePen, "file-image": FileImage, images: Images, "file-archive": FileArchive, "file-code": FileCode, "file-text": FileText,
  flask: FlaskConical, newspaper: Newspaper, wrench: Wrench,
  share: Share2, link: Link, check: Check, "thumbs-up": ThumbsUp, "thumbs-down": ThumbsDown,
  message: MessageSquare, x: X, send: Send, mail: Mail, arrow: ArrowRight,
  shield: Shield, "shield-check": ShieldCheck, sparkles: Sparkles, "map-pin-off": MapPinOff, "eye-off": EyeOff, "qr-code": QrCode,
  film: Film, image: Image, clapperboard: Clapperboard, scissors: Scissors, smartphone: Smartphone,
  combine: Combine, split: Split, "layout-grid": LayoutGrid,
  type: Type, "image-plus": ImagePlus, highlighter: Highlighter, eraser: Eraser, download: Download, "list-ordered": ListOrdered, stamp: Stamp, lock: Lock, "lock-open": LockOpen,
  "image-minus": ImageMinus, scaling: Scaling, refresh: RefreshCw, "id-card": IdCard,
  "scan-text": ScanText, dices: Dices, "file-key": FileKey, "link-2-off": Link2Off, hash: Hash, timer: Timer, braces: Braces,
};

/** @param {{ name: string, size?: number, strokeWidth?: number, className?: string }} props */
export default function LucideIcon({ name, size = 18, strokeWidth = 2, className = undefined }) {
  const C = ICONS[name];
  return C ? <C size={size} strokeWidth={strokeWidth} className={className} aria-hidden="true" /> : null;
}
