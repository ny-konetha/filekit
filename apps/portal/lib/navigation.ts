import type { Component } from 'vue'
import { ArrowRightLeft, BriefcaseBusiness, Combine, Crop, Eraser, FileDown, FileImage, FileInput, FileMinus, FileOutput, EyeOff, FilePen, FilePenLine, FileSearch, FileSpreadsheet, FileText, FileType, Hash, Mail, Landmark, Image, ImageDown, Images, LayoutGrid, Lock, LockOpen, Minimize2, Presentation, QrCode, RotateCw, Scaling, ScanText, Scissors, ScrollText, Smartphone, Sheet, Signature, Stamp, Table2, UserRound } from '@lucide/vue'
import { msg } from '@/lib/i18n'
import { findTool, type Tool, type ToolGroup, tools } from '@/lib/tools'

export interface NavItem extends Tool {
  icon: Component
}

export interface NavGroup {
  title: ToolGroup
  icon: Component
  items: NavItem[]
}

export interface NavMenu {
  title: ToolGroup
  icon: Component
  sections: { title: string, items: NavItem[] }[]
}

// Tools are listed in lib/tools.ts; here they get their icons and menus. Add a new
// tool to TOOL_ICONS and MENUS; a new group (e.g. Video) to GROUPS and ToolGroup too.
const TOOL_ICONS: Record<string, Component> = {
  '/image/extract-text': ScanText,
  '/image/compress': ImageDown,
  '/image/resize': Scaling,
  '/image/convert': ArrowRightLeft,
  '/image/to-pdf': FileImage,
  '/image/heic-to-jpg': Smartphone,
  '/image/jpg-to-pdf': Images,
  '/image/to-text-pdf': FileType,
  '/image/crop': Crop,
  '/image/remove-background': Eraser,
  '/image/passport-photo': UserRound,
  '/image/us-passport-photo': UserRound,
  '/image/australian-passport-photo': UserRound,
  '/image/to-excel': Sheet,
  '/image/to-word': FilePenLine,
  '/image/qr-code': QrCode,
  '/pdf/merge': Combine,
  '/pdf/split': Scissors,
  '/pdf/organize': LayoutGrid,
  '/pdf/rotate': RotateCw,
  '/pdf/delete-pages': FileMinus,
  '/pdf/compress': FileDown,
  '/pdf/compress-to-size': Minimize2,
  '/pdf/protect': Lock,
  '/pdf/unlock': LockOpen,
  '/pdf/to-images': FileOutput,
  '/pdf/to-jpg': FileImage,
  '/pdf/from-word': FileInput,
  '/pdf/from-powerpoint': Presentation,
  '/pdf/from-excel': Table2,
  '/pdf/from-document': FileType,
  '/office/winmail-dat-opener': Mail,
  '/open': FileSearch,
  '/pdf/extract-text': FileSearch,
  '/pdf/page-numbers': Hash,
  '/pdf/watermark': Stamp,
  '/pdf/sign': Signature,
  '/pdf/edit': FilePen,
  '/pdf/redact': EyeOff,
  '/pdf/to-excel': FileSpreadsheet,
  '/pdf/to-word': ScrollText,
  '/pdf/bank-statement-to-excel': Landmark,
}

const GROUPS: { title: ToolGroup, icon: Component }[] = [
  { title: 'Image', icon: Image },
  { title: 'PDF', icon: FileText },
  { title: msg('Office') as ToolGroup, icon: BriefcaseBusiness },
]

// A tool can be in two menus, where people may look for it in either
const MENUS: Record<ToolGroup, { title: string, tools: string[] }[]> = {
  Image: [
    { title: msg('Edit and create'), tools: ['/image/compress', '/image/resize', '/image/crop', '/image/remove-background', '/image/passport-photo', '/image/us-passport-photo', '/image/australian-passport-photo', '/image/convert', '/image/heic-to-jpg', '/image/qr-code'] },
    { title: msg('To text and documents'), tools: ['/image/extract-text', '/image/jpg-to-pdf', '/image/to-pdf', '/image/to-text-pdf', '/image/to-word', '/image/to-excel'] },
  ],
  PDF: [
    { title: msg('Organize|pages'), tools: ['/pdf/merge', '/pdf/split', '/pdf/organize', '/pdf/rotate', '/pdf/delete-pages'] },
    { title: msg('Edit and sign'), tools: ['/pdf/edit', '/pdf/sign', '/pdf/page-numbers', '/pdf/watermark', '/pdf/redact'] },
    { title: msg('Compress and protect'), tools: ['/pdf/compress', '/pdf/compress-to-size', '/pdf/protect', '/pdf/unlock'] },
    { title: msg('Convert from PDF'), tools: ['/pdf/to-word', '/pdf/to-excel', '/pdf/to-jpg', '/pdf/to-images', '/pdf/extract-text'] },
  ],
  Office: [
    { title: msg('To PDF'), tools: ['/pdf/from-word', '/pdf/from-powerpoint', '/pdf/from-excel', '/pdf/from-document'] },
    { title: msg('To Word or Excel'), tools: ['/pdf/to-word', '/pdf/to-excel', '/pdf/bank-statement-to-excel', '/image/to-word', '/image/to-excel'] },
    { title: msg('Email'), tools: ['/office/winmail-dat-opener'] },
  ],
}

export function withIcon(tool: Tool): NavItem {
  return { ...tool, icon: TOOL_ICONS[tool.to] ?? FileText }
}

/** Every tool once, in its own group: the home page, the footer and the About page. */
export const navigation: NavGroup[] = GROUPS.map(group => ({
  ...group,
  items: tools.filter(tool => tool.group === group.title).map(withIcon),
}))

/** The navbar and the mobile menu. */
export const menus: NavMenu[] = GROUPS.map(group => ({
  ...group,
  sections: MENUS[group.title].map(({ title, tools }) => ({ title, items: tools.map(to => withIcon(findTool(to))) })),
}))
