import type { Component } from 'vue'
import { ArrowRightLeft, Combine, FileDown, FileImage, FileOutput, FileSearch, FileSpreadsheet, FileText, FileType, Image, ImageDown, Scaling, ScanText, Scissors, Sheet } from '@lucide/vue'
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
  '/image/to-excel': Sheet,
  '/pdf/merge': Combine,
  '/pdf/split': Scissors,
  '/pdf/compress': FileDown,
  '/pdf/to-images': FileOutput,
  '/pdf/extract-text': FileSearch,
  '/pdf/to-excel': FileSpreadsheet,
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
