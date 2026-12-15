import {
  ArrowCounterClockwise as PhArrowCounterClockwise,
  ArrowLeft as PhArrowLeft,
  ArrowRight as PhArrowRight,
  ArrowsClockwise as PhArrowsClockwise,
  Archive as PhArchive,
  Basket as PhBasket,
  Bell as PhBell,
  BookOpen as PhBookOpen,
  BowlFood as PhBowlFood,
  CalendarPlus as PhCalendarPlus,
  Camera as PhCamera,
  CaretDown as PhCaretDown,
  CaretLeft as PhCaretLeft,
  CaretRight as PhCaretRight,
  Check as PhCheck,
  ChefHat as PhChefHat,
  CircleNotch as PhCircleNotch,
  Clock as PhClock,
  Cloud as PhCloud,
  CloudSlash as PhCloudSlash,
  Coffee as PhCoffee,
  Cookie as PhCookie,
  Copy as PhCopy,
  Crown as PhCrown,
  DotsThree as PhDotsThree,
  DownloadSimple as PhDownloadSimple,
  FileText as PhFileText,
  ForkKnife as PhForkKnife,
  Funnel as PhFunnel,
  GearSix as PhGearSix,
  Globe as PhGlobe,
  Heart as PhHeart,
  House as PhHouse,
  Image as PhImage,
  MagnifyingGlass as PhMagnifyingGlass,
  MapPin as PhMapPin,
  Microphone as PhMicrophone,
  Minus as PhMinus,
  MoonStars as PhMoonStars,
  Notebook as PhNotebook,
  Package as PhPackage,
  PencilSimple as PhPencilSimple,
  Plus as PhPlus,
  Receipt as PhReceipt,
  Scales as PhScales,
  Shapes as PhShapes,
  ShareNetwork as PhShareNetwork,
  Shield as PhShield,
  ShieldCheck as PhShieldCheck,
  SignOut as PhSignOut,
  SlidersHorizontal as PhSlidersHorizontal,
  Storefront as PhStorefront,
  Tag as PhTag,
  Trash as PhTrash,
  UploadSimple as PhUploadSimple,
  UserMinus as PhUserMinus,
  Users as PhUsers,
  Wallet as PhWallet,
  Warning as PhWarning,
  WifiSlash as PhWifiSlash,
  X as PhX,
} from "@phosphor-icons/react/dist/ssr";
import type { Icon as PhIcon, IconWeight } from "@phosphor-icons/react";

const DEFAULT_WEIGHT: IconWeight = "duotone";

export interface IconProps {
  size?: number;
  strokeWidth?: number;
  weight?: IconWeight;
  className?: string;
}

function phosphorIcon(Glyph: PhIcon, defaultWeight: IconWeight = DEFAULT_WEIGHT) {
  return function PhosphorWrappedIcon({ size = 24, strokeWidth, weight, className }: IconProps) {
    const resolvedWeight = weight ?? (strokeWidth && strokeWidth >= 2.2 ? "bold" : defaultWeight);
    return <Glyph size={size} weight={resolvedWeight} className={className} aria-hidden />;
  };
}

/** Acasă */
export const HouseIcon = phosphorIcon(PhHouse);
/** Cumpărături */
export const BasketIcon = phosphorIcon(PhBasket);
/** Rețete */
export const RecipeBookIcon = phosphorIcon(PhBookOpen);
/** Buget */
export const PurseIcon = phosphorIcon(PhWallet);
/** Cămară */
export const JarIcon = phosphorIcon(PhPackage);
/** Bonul fiscal */
export const ReceiptIcon = phosphorIcon(PhReceipt);
/** Istoricul */
export const NotebookIcon = phosphorIcon(PhNotebook);
/** „Se reia” */
export const AgainIcon = phosphorIcon(PhArrowCounterClockwise, "regular");
/** Mic dejun */
export const MealMorningIcon = phosphorIcon(PhCoffee);
/** Prânz */
export const MealNoonIcon = phosphorIcon(PhForkKnife);
/** Cină */
export const MealEveningIcon = phosphorIcon(PhMoonStars);
/** Gustări */
export const MealSnackIcon = phosphorIcon(PhCookie);
/** Bol cald cu abur */
export const WarmBowlIcon = phosphorIcon(PhBowlFood);

export const AlertTriangle = phosphorIcon(PhWarning);
export const Archive = phosphorIcon(PhArchive);
export const ArrowLeft = phosphorIcon(PhArrowLeft, "regular");
export const ArrowRight = phosphorIcon(PhArrowRight, "regular");
export const Bell = phosphorIcon(PhBell);
export const CalendarPlus = phosphorIcon(PhCalendarPlus);
export const Camera = phosphorIcon(PhCamera);
export const Check = phosphorIcon(PhCheck, "bold");
export const ChefHat = phosphorIcon(PhChefHat);
export const ChevronDown = phosphorIcon(PhCaretDown, "regular");
export const ChevronLeft = phosphorIcon(PhCaretLeft, "regular");
export const ChevronRight = phosphorIcon(PhCaretRight, "regular");
export const Clock = phosphorIcon(PhClock);
export const Cloud = phosphorIcon(PhCloud);
export const CloudOff = phosphorIcon(PhCloudSlash);
export const Copy = phosphorIcon(PhCopy);
export const Crown = phosphorIcon(PhCrown);
export const Download = phosphorIcon(PhDownloadSimple, "regular");
export const FileText = phosphorIcon(PhFileText);
export const Globe = phosphorIcon(PhGlobe);
export const Heart = phosphorIcon(PhHeart);
export const ImageIcon = phosphorIcon(PhImage);
export const ListFilter = phosphorIcon(PhFunnel);
export const Loader2 = phosphorIcon(PhCircleNotch, "regular");
export const LogOut = phosphorIcon(PhSignOut, "regular");
export const MapPin = phosphorIcon(PhMapPin);
export const Mic = phosphorIcon(PhMicrophone);
export const Minus = phosphorIcon(PhMinus, "bold");
export const MoreHorizontal = phosphorIcon(PhDotsThree, "bold");
export const Pencil = phosphorIcon(PhPencilSimple);
export const Plus = phosphorIcon(PhPlus, "bold");
export const RefreshCw = phosphorIcon(PhArrowsClockwise, "regular");
export const Scale = phosphorIcon(PhScales);
export const Search = phosphorIcon(PhMagnifyingGlass, "regular");
export const Settings = phosphorIcon(PhGearSix);
export const Shapes = phosphorIcon(PhShapes);
export const Share2 = phosphorIcon(PhShareNetwork);
export const Shield = phosphorIcon(PhShield);
export const ShieldCheck = phosphorIcon(PhShieldCheck);
export const SlidersHorizontal = phosphorIcon(PhSlidersHorizontal, "regular");
export const Store = phosphorIcon(PhStorefront);
export const Tags = phosphorIcon(PhTag);
export const Trash2 = phosphorIcon(PhTrash);
export const Upload = phosphorIcon(PhUploadSimple, "regular");
export const UserMinus = phosphorIcon(PhUserMinus);
export const Users = phosphorIcon(PhUsers);
export const WifiOff = phosphorIcon(PhWifiSlash, "regular");
export const X = phosphorIcon(PhX, "bold");
