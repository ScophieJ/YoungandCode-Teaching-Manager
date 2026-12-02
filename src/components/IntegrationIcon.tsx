import {
  BookOpen,
  Calculator,
  Code2,
  FileText,
  FolderOpen,
  Globe,
  Layers,
  LayoutGrid,
  MessageSquare,
  PenTool,
  PlayCircle,
  Sparkles,
  Trophy,
  Video,
  Wrench,
} from 'lucide-react';
import type { IntegrationAccentColor } from '../types/teaching';

const ACCENT_BOX_CLASSES: Record<IntegrationAccentColor, string> = {
  blue: 'bg-blue-50 dark:bg-blue-500/15 text-blue-600 dark:text-blue-300 border-blue-200/80 dark:border-blue-500/30',
  indigo:
    'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-300 border-indigo-200/80 dark:border-indigo-500/30',
  violet:
    'bg-violet-50 dark:bg-violet-500/15 text-violet-600 dark:text-violet-300 border-violet-200/80 dark:border-violet-500/30',
  teal: 'bg-teal-50 dark:bg-teal-500/15 text-teal-600 dark:text-teal-300 border-teal-200/80 dark:border-teal-500/30',
  emerald:
    'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border-emerald-200/80 dark:border-emerald-500/30',
  orange:
    'bg-orange-50 dark:bg-orange-500/15 text-orange-600 dark:text-orange-300 border-orange-200/80 dark:border-orange-500/30',
  amber:
    'bg-amber-50 dark:bg-amber-500/15 text-amber-600 dark:text-amber-300 border-amber-200/80 dark:border-amber-500/30',
  rose: 'bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-300 border-rose-200/80 dark:border-rose-500/30',
  slate:
    'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700',
};

interface IntegrationIconProps {
  iconKey: string;
  accentColor: IntegrationAccentColor;
  size?: 'sm' | 'md' | 'lg';
}

export function IntegrationIcon({
  iconKey,
  accentColor,
  size = 'md',
}: IntegrationIconProps) {
  const boxClass = ACCENT_BOX_CLASSES[accentColor] ?? ACCENT_BOX_CLASSES.blue;
  const sizeClass =
    size === 'sm'
      ? 'w-8 h-8 rounded-lg'
      : size === 'lg'
        ? 'w-12 h-12 rounded-2xl'
        : 'w-10 h-10 rounded-xl';
  const iconSize = size === 'sm' ? 'w-4 h-4' : size === 'lg' ? 'w-6 h-6' : 'w-5 h-5';

  let Icon = Globe;
  switch (iconKey) {
    case 'miro':
    case 'layers':
      Icon = Layers;
      break;
    case 'google_classroom':
    case 'book':
      Icon = BookOpen;
      break;
    case 'google_meet':
    case 'zoom':
    case 'ms_teams':
    case 'video':
      Icon = Video;
      break;
    case 'google_docs':
    case 'ms_onenote':
    case 'notion':
      Icon = FileText;
      break;
    case 'google_drive':
      Icon = FolderOpen;
      break;
    case 'youtube':
      Icon = PlayCircle;
      break;
    case 'canva':
      Icon = PenTool;
      break;
    case 'padlet':
      Icon = MessageSquare;
      break;
    case 'kahoot':
    case 'quizizz':
      Icon = Trophy;
      break;
    case 'github':
    case 'sololearn':
    case 'replit':
    case 'scratch':
    case 'code':
      Icon = Code2;
      break;
    case 'geogebra':
    case 'desmos':
    case 'calculator':
      Icon = Calculator;
      break;
    case 'gemini':
    case 'sparkles':
      Icon = Sparkles;
      break;
    case 'wrench':
      Icon = Wrench;
      break;
    default:
      Icon = LayoutGrid;
      break;
  }

  return (
    <div
      className={`${sizeClass} border flex items-center justify-center shrink-0 ${boxClass}`}
      aria-hidden="true"
    >
      <Icon className={iconSize} />
    </div>
  );
}
