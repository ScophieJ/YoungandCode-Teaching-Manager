import programmingLabImg from '../assets/images/cat_programming_lab_1796333223869.jpg';
import cybersecurityOpsImg from '../assets/images/cat_cybersecurity_ops_1796333225803.jpg';
import graphicsDesignImg from '../assets/images/cat_graphics_design_1796333225019.jpg';
import mathematicsStudyImg from '../assets/images/cat_mathematics_study_1796333224728.jpg';
import educatorAnalyticsImg from '../assets/images/portal_educator_analytics_1796333225331.jpg';
import mentorshipSessionImg from '../assets/images/portal_mentorship_session_1796333224934.jpg';
import heroAnalyticsImg from '../assets/images/hero_academic_analytics_display_1796310463864.jpg';
import heroCodingMathImg from '../assets/images/hero_coding_math_mentorship_1796310464229.jpg';
import heroCollaborativeImg from '../assets/images/hero_collaborative_tech_learning_1796310461356.jpg';
import heroClassroomImg from '../assets/images/hero_digital_classroom_environment_1796310462159.jpg';
import heroWorkspaceImg from '../assets/images/hero_modern_educator_workspace_1796310461710.jpg';
import { TechCategory } from '../types/teaching';

export interface VisualAsset {
  src: string;
  alt: string;
  fallbackGradient: string;
  label: string;
}

export const VISUAL_ASSETS = {
  programmingLab: {
    src: programmingLabImg,
    alt: 'Students collaborating and writing software on dual monitors inside a bright computer science lab',
    fallbackGradient: 'from-[#172033] via-[#4C1D95] to-[#6D28D9]',
    label: 'Programming & Software Engineering',
  },
  cybersecurityOps: {
    src: cybersecurityOpsImg,
    alt: 'Cybersecurity analyst workstation with network topology diagrams and dark terminal monitors',
    fallbackGradient: 'from-[#0F172A] via-[#172033] to-[#4C1D95]',
    label: 'Cybersecurity & Networking',
  },
  graphicsDesign: {
    src: graphicsDesignImg,
    alt: 'Digital media design workstation with color-calibrated ultrawide display and stylus drawing tablet',
    fallbackGradient: 'from-[#4C1D95] via-[#6D28D9] to-[#F97316]',
    label: 'Graphics Design & Digital Media',
  },
  mathematicsStudy: {
    src: mathematicsStudyImg,
    alt: 'Academic mathematics desk with digital geometry diagrams on tablet and structured notebooks',
    fallbackGradient: 'from-[#172033] via-[#312E81] to-[#6D28D9]',
    label: 'Academic Mathematics & STEM',
  },
  educatorAnalytics: {
    src: educatorAnalyticsImg,
    alt: 'Educator reviewing student academic performance charts on a laptop in a modern campus workspace',
    fallbackGradient: 'from-[#4C1D95] via-[#6D28D9] to-[#172033]',
    label: 'Educator Academic Insights',
  },
  mentorshipSession: {
    src: mentorshipSessionImg,
    alt: 'Instructor mentoring students around a seminar table with laptops and interactive display',
    fallbackGradient: 'from-[#172033] via-[#4C1D95] to-[#EA580C]',
    label: 'Guided Classroom Mentorship',
  },
  heroAnalytics: {
    src: heroAnalyticsImg,
    alt: 'Modern workstation displaying student academic progress analytics and completion metrics',
    fallbackGradient: 'from-[#172033] to-[#4C1D95]',
    label: 'Progress Analytics',
  },
  heroCodingMath: {
    src: heroCodingMathImg,
    alt: 'Mentor guiding a student through analytical mathematics diagrams and code exercises',
    fallbackGradient: 'from-[#172033] to-[#6D28D9]',
    label: 'Guided Mentorship',
  },
  heroCollaborative: {
    src: heroCollaborativeImg,
    alt: 'Educator and learners working together in a glass-walled technology classroom',
    fallbackGradient: 'from-[#4C1D95] to-[#172033]',
    label: 'Collaborative Studio',
  },
  heroClassroom: {
    src: heroClassroomImg,
    alt: 'Technology-enabled academic learning studio with interactive wall display',
    fallbackGradient: 'from-[#172033] to-[#4C1D95]',
    label: 'Connected Campus',
  },
  heroWorkspace: {
    src: heroWorkspaceImg,
    alt: 'Educator planning structured lessons on an ultrawide digital workstation',
    fallbackGradient: 'from-[#4C1D95] to-[#6D28D9]',
    label: 'Curriculum Planning',
  },
} as const satisfies Record<string, VisualAsset>;

export function getCourseCategoryAsset(
  division: 'technology' | 'academic' | string,
  category: string
): VisualAsset {
  if (division === 'academic') {
    return VISUAL_ASSETS.mathematicsStudy;
  }

  switch (category) {
    case TechCategory.PROGRAMMING_SOFTWARE:
      return VISUAL_ASSETS.programmingLab;
    case TechCategory.CYBERSECURITY:
    case TechCategory.NETWORKING_IT_SUPPORT:
      return VISUAL_ASSETS.cybersecurityOps;
    case TechCategory.GRAPHICS_DIGITAL_MEDIA:
      return VISUAL_ASSETS.graphicsDesign;
    case TechCategory.DATA_AI:
      return VISUAL_ASSETS.heroAnalytics;
    case TechCategory.EMERGING_TECH:
      return VISUAL_ASSETS.heroClassroom;
    default:
      return VISUAL_ASSETS.programmingLab;
  }
}
