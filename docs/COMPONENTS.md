# ITSM - Gestión de Servicios de TI - Component Library

## Overview

This document describes the component library used in ITSM - Gestión de Servicios de TI. Built with React, Tailwind CSS, and Radix UI primitives.

## Design Tokens

### Colors

| Token           | Light Mode        | Dark Mode         | Usage              |
| --------------- | ----------------- | ----------------- | ------------------ |
| `--primary`     | 217 91.2% 59.8%   | 217 91.2% 59.8%   | Primary actions    |
| `--secondary`   | 210 40% 96%       | 217.2 32.6% 17.5% | Secondary elements |
| `--accent`      | 160 84% 39%       | 160 84% 39%       | Success/highlights |
| `--destructive` | 0 84.2% 60.2%     | 0 62.8% 30.6%     | Error states       |
| `--muted`       | 210 40% 96%       | 217.2 32.6% 17.5% | Backgrounds        |
| `--border`      | 214.3 31.8% 91.4% | 217.2 32.6% 17.5% | Borders            |

### Typography

- **Font Family**: Inter (sans-serif)
- **Scale**: 12px, 14px, 16px, 18px, 20px, 24px, 30px, 36px

### Spacing

- Uses Tailwind's default spacing scale (0.5rem = 8px base)

### Border Radius

- `--radius`: 0.5rem (8px) default
- `sm`: calc(var(--radius) - 2px)
- `md`: calc(var(--radius) - 2px)
- `lg`: var(--radius)

---

## UI Components (51 components)

### Core Components

#### Button

- **File**: `src/components/ui/button.tsx`
- **Variants**: `default`, `destructive`, `outline`, `secondary`, `ghost`, `link`
- **Sizes**: `default`, `sm`, `lg`, `icon`
- **Usage**:

```tsx
<Button variant="default" size="default">
  Click me
</Button>
```

#### Input

- **File**: `src/components/ui/input.tsx`
- **Variants**: Default, with icon, with label
- **Usage**:

```tsx
<Input type="text" placeholder="Enter text..." />
```

#### Card

- **File**: `src/components/ui/card.tsx`
- **Parts**: Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter
- **Usage**:

```tsx
<Card>
  <CardHeader>
    <CardTitle>Title</CardTitle>
    <CardDescription>Description</CardDescription>
  </CardHeader>
  <CardContent>Content here</CardContent>
</Card>
```

#### Dialog

- **File**: `src/components/ui/dialog.tsx`
- **Parts**: Dialog, DialogTrigger, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter
- **Usage**:

```tsx
<Dialog open={isOpen} onOpenChange={setIsOpen}>
  <DialogTrigger>Open</DialogTrigger>
  <DialogContent>
    <DialogHeader>
      <DialogTitle>Title</DialogTitle>
    </DialogHeader>
  </DialogContent>
</Dialog>
```

#### Select

- **File**: `src/components/ui/select.tsx`
- **Parts**: Select, SelectTrigger, SelectValue, SelectContent, SelectItem
- **Usage**:

```tsx
<Select onValueChange={handleChange}>
  <SelectTrigger>
    <SelectValue placeholder="Select..." />
  </SelectTrigger>
  <SelectContent>
    <SelectItem value="option1">Option 1</SelectItem>
  </SelectContent>
</Select>
```

#### Table

- **File**: `src/components/ui/table.tsx`
- **Parts**: Table, TableHeader, TableBody, TableRow, TableHead, TableCell, TableCaption
- **Usage**:

```tsx
<Table>
  <TableHeader>
    <TableRow>
      <TableHead>Header</TableHead>
    </TableRow>
  </TableHeader>
  <TableBody>
    <TableRow>
      <TableCell>Data</TableCell>
    </TableRow>
  </TableBody>
</Table>
```

---

### Form Components

#### Form

- **File**: `src/components/ui/form.tsx`
- **Parts**: Form, FormField, FormItem, FormLabel, FormControl, FormDescription, FormMessage
- **Usage**: See Auth.tsx or PurchaseForm.tsx for examples

#### Label

- **File**: `src/components/ui/label.tsx`
- **Usage**:

```tsx
<Label htmlFor="field">Label text</Label>
<Input id="field" />
```

#### Textarea

- **File**: `src/components/ui/textarea.tsx`
- **Usage**:

```tsx
<Textarea placeholder="Enter description..." />
```

---

### Feedback Components

#### Toast / Sonner

- **File**: `src/components/ui/toast.tsx`, `src/components/ui/sonner.tsx`
- **Usage**:

```tsx
import { toast } from "sonner";

toast.success("Operation successful");
toast.error("An error occurred");
toast.info("Information");
```

#### Alert

- **File**: `src/components/ui/alert.tsx`
- **Variants**: default, destructive
- **Usage**:

```tsx
<Alert>
  <AlertTitle>Title</AlertTitle>
  <AlertDescription>Description</AlertDescription>
</Alert>
```

#### Progress

- **File**: `src/components/ui/progress.tsx`
- **Usage**:

```tsx
<Progress value={75} />
```

#### Skeleton

- **File**: `src/components/ui/skeleton.tsx`
- **Usage**:

```tsx
<Skeleton className="h-4 w-32" />
```

---

### Navigation

#### Tabs

- **File**: `src/components/ui/tabs.tsx`
- **Parts**: Tabs, TabsList, TabsTrigger, TabsContent
- **Usage**:

```tsx
<Tabs defaultValue="tab1">
  <TabsList>
    <TabsTrigger value="tab1">Tab 1</TabsTrigger>
  </TabsList>
  <TabsContent value="tab1">Content</TabsContent>
</Tabs>
```

#### Navigation Menu

- **File**: `src/components/ui/navigation-menu.tsx`
- **Usage**: App navigation sidebar

#### Breadcrumb

- **File**: `src/components/ui/breadcrumb.tsx`
- **Usage**: Page navigation

#### Pagination

- **File**: `src/components/ui/pagination.tsx`
- **Usage**: Table pagination

---

### Overlay Components

#### Popover

- **File**: `src/components/ui/popover.tsx`
- **Usage**: Dropdown content

#### Tooltip

- **File**: `src/components/ui/tooltip.tsx`
- **Usage**:

```tsx
<TooltipProvider>
  <Tooltip>
    <TooltipTrigger>Hover me</TooltipTrigger>
    <TooltipContent>Tooltip text</TooltipContent>
  </Tooltip>
</TooltipProvider>
```

#### Sheet (Slide-out panel)

- **File**: `src/components/ui/sheet.tsx`
- **Usage**: Side panels

#### Drawer

- **File**: `src/components/ui/drawer.tsx`
- **Usage**: Mobile-friendly slide panels

---

### Data Display

#### Badge

- **File**: `src/components/ui/badge.tsx`
- **Variants**: default, secondary, destructive, outline
- **Usage**:

```tsx
<Badge variant="default">Label</Badge>
```

#### Avatar

- **File**: `src/components/ui/avatar.tsx`
- **Parts**: Avatar, AvatarImage, AvatarFallback
- **Usage**:

```tsx
<Avatar>
  <AvatarImage src="image.jpg" />
  <AvatarFallback>AB</AvatarFallback>
</Avatar>
```

#### Calendar

- **File**: `src/components/ui/calendar.tsx`
- **Usage**: Date picker

#### Hover Card

- **File**: `src/components/ui/hover-card.tsx`
- **Usage**: Rich hover content

---

### Data Input

#### Checkbox

- **File**: `src/components/ui/checkbox.tsx`
- **Usage**:

```tsx
<Checkbox checked={checked} onCheckedChange={setChecked} />
```

#### Radio Group

- **File**: `src/components/ui/radio-group.tsx`
- **Usage**: Single selection

#### Switch

- **File**: `src/components/ui/switch.tsx`
- **Usage**: Toggle on/off

#### Slider

- **File**: `src/components/ui/slider.tsx`
- **Usage**: Range selection

#### Toggle

- **File**: `src/components/ui/toggle.tsx`
- **Usage**: Press and hold toggle

#### Input OTP

- **File**: `src/components/ui/input-otp.tsx`
- **Usage**: One-time password input

---

### Layout

#### Scroll Area

- **File**: `src/components/ui/scroll-area.tsx`
- **Usage**: Custom scroll containers

#### Separator

- **File**: `src/components/ui/separator.tsx`
- **Usage**: Visual dividers

#### Resizable

- **File**: `src/components/ui/resizable.tsx`
- **Usage**: Resizable panels

#### Aspect Ratio

- **File**: `src/components/ui/aspect-ratio.tsx`
- **Usage**: Maintain element proportions

#### Carousel

- **File**: `src/components/ui/carousel.tsx`
- **Usage**: Image/content sliders

---

### Actions

#### Dropdown Menu

- **File**: `src/components/ui/dropdown-menu.tsx`
- **Usage**: Context menus

#### Context Menu

- **File**: `src/components/ui/context-menu.tsx`
- **Usage**: Right-click menus

#### Command

- **File**: `src/components/ui/command.tsx`
- **Usage**: Command palette

#### Menubar

- **File**: `src/components/ui/menubar.tsx`
- **Usage**: Desktop-style menus

#### Accordion

- **File**: `src/components/ui/accordion.tsx`
- **Usage**: Collapsible sections

#### Collapsible

- **File**: `src/components/ui/collapsible.tsx`
- **Usage**: Show/hide content

---

### Specialized

#### Chart

- **File**: `src/components/ui/chart.tsx`
- **Usage**: Recharts wrapper for dashboard

#### Rich Text Editor

- **File**: `src/components/ui/rich-text-editor.tsx`
- **Usage**: TipTap-based WYSIWYG editor

#### Sidebar

- **File**: `src/components/ui/sidebar.tsx`
- **Usage**: App navigation sidebar

#### Alert Dialog

- **File**: `src/components/ui/alert-dialog.tsx`
- **Usage**: Destructive action confirmations

---

## Custom Components

### Invoice-specific

#### CFDIDropzone

- **File**: `src/components/ui/CFDIDropzone.tsx`
- **Usage**: Drag-and-drop CFDI XML/PDF upload
- **Props**:
  - `onDataExtracted`: Callback with extracted invoice data
  - `onFileSelected`: Optional file selection callback

---

## Iconography

Uses **Lucide React** for icons.

### Common Icons

```tsx
import {
  FileText,
  Plus,
  Search,
  Filter,
  Eye,
  CheckCircle,
  Loader2,
  AlertCircle,
} from "lucide-react";
```

---

## Best Practices

### Accessibility

- All interactive elements have focus states
- Use semantic HTML (buttons for actions, links for navigation)
- Include ARIA labels where needed
- Ensure color contrast meets WCAG AA (4.5:1)

### Performance

- Use `Skeleton` components during loading
- Implement lazy loading for heavy components
- Use `useMemo` and `useCallback` for expensive operations

### Responsive Design

- Mobile-first approach
- Touch targets minimum 44x44px
- Test on multiple screen sizes
- Use Tailwind's responsive prefixes (`sm:`, `md:`, `lg:`)

### Dark Mode

- Uses Tailwind's `dark:` variant
- CSS variables defined in `src/index.css`
- Test both light and dark themes

---

## Dependencies

- **React**: 18.x
- **Tailwind CSS**: 3.x
- **Radix UI**: Various primitives
- **Lucide React**: Icons
- **date-fns**: Date formatting
- **React Hook Form**: Form management
- **Zod**: Schema validation
- **Sonner**: Toast notifications
- **Recharts**: Charts
- **TipTap**: Rich text editor

---

_Last updated: ${new Date().toISOString().split('T')[0]}_
