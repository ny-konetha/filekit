import type { Component } from 'vue'
import { ArrowRightLeft, Combine, Crop, FileDown, FileImage, FileInput, FileMinus, FileOutput, EyeOff, FilePen, FilePenLine, FileSearch, FileSpreadsheet, FileText, FileType, Hash, Image, ImageDown, LayoutGrid, Lock, LockOpen, Presentation, QrCode, RotateCw, Scaling, ScanText, Scissors, ScrollText, Sheet, Signature, Stamp, Table2 } from '@lucide/vue'
import { type Tool, type ToolGroup, tools } from '@/lib/tools'

export interface NavItem extends Tool {
  icon: Component
}

export interface NavGroup {
  title: ToolGroup
  icon: Component
  items: NavItem[]
}

// Tools are listed in lib/tools.ts; here they get their icons and menus.
// Add a new group (e.g. Video, Audio) here and in ToolGroup, and it appears in
// the desktop navbar, the mobile menu and the home page.
const TOOL_ICONS: Record<string, Component> = {
  '/image/extract-text': ScanText,
  '/image/compress': ImageDown,
  '/image/resize': Scaling,
  '/image/convert': ArrowRightLeft,
  '/image/to-pdf': FileImage,
  '/image/to-text-pdf': FileType,
  '/image/crop': Crop,
  '/image/to-excel': Sheet,
  '/image/to-word': FilePenLine,
  '/image/qr-code': QrCode,
  '/pdf/merge': Combine,
  '/pdf/split': Scissors,
  '/pdf/organize': LayoutGrid,
  '/pdf/rotate': RotateCw,
  '/pdf/delete-pages': FileMinus,
  '/pdf/compress': FileDown,
  '/pdf/protect': Lock,
  '/pdf/unlock': LockOpen,
  '/pdf/to-images': FileOutput,
  '/pdf/from-word': FileInput,
  '/pdf/from-powerpoint': Presentation,
  '/pdf/from-excel': Table2,
  '/pdf/extract-text': FileSearch,
  '/pdf/page-numbers': Hash,
  '/pdf/watermark': Stamp,
  '/pdf/sign': Signature,
  '/pdf/edit': FilePen,
  '/pdf/redact': EyeOff,
  '/pdf/to-excel': FileSpreadsheet,
  '/pdf/to-word': ScrollText,
}

const GROUPS: { title: ToolGroup, icon: Component }[] = [
  { title: 'Image', icon: Image },
  { title: 'PDF', icon: FileText },
]

export const navigation: NavGroup[] = GROUPS.map(group => ({
  ...group,
  items: tools
    .filter(tool => tool.group === group.title)
    .map(tool => ({ ...tool, icon: TOOL_ICONS[tool.to] ?? FileText })),
}))
