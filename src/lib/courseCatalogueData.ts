import {
  CurriculumFrameworkId,
  Subject,
  TechCategory,
  type AcademicGradeLevel,
  type CatalogCourse,
  type CurriculumFrameworkConfig,
  type CurriculumFrameworkScope,
  type CurriculumModuleSummary,
  type CurriculumTemplate,
  type CurriculumTopic,
  type TechSkillLevel,
} from '../types/teaching';

export const PRIMARY_GRADES: AcademicGradeLevel[] = [
  'Primary 1',
  'Primary 2',
  'Primary 3',
  'Primary 4',
  'Primary 5',
  'Primary 6',
];

export const JSS_GRADES: AcademicGradeLevel[] = ['JSS 1', 'JSS 2', 'JSS 3'];
export const SS_GRADES: AcademicGradeLevel[] = ['SS 1', 'SS 2', 'SS 3'];

export const ACADEMIC_GRADES: AcademicGradeLevel[] = [
  ...PRIMARY_GRADES,
  ...JSS_GRADES,
  ...SS_GRADES,
];

export const TECH_SKILL_LEVELS: TechSkillLevel[] = [
  'Beginner',
  'Intermediate',
  'Advanced',
];

export const ALL_ENROLLMENT_LEVELS: string[] = [
  ...TECH_SKILL_LEVELS,
  ...ACADEMIC_GRADES,
];

export const TECH_CATEGORIES_ORDER: TechCategory[] = [
  TechCategory.PROGRAMMING_SOFTWARE,
  TechCategory.CYBERSECURITY,
  TechCategory.NETWORKING_IT_SUPPORT,
  TechCategory.GRAPHICS_DIGITAL_MEDIA,
  TechCategory.DATA_AI,
  TechCategory.EMERGING_TECH,
];

export const CURRICULUM_FRAMEWORKS: Record<
  CurriculumFrameworkId,
  CurriculumFrameworkConfig
> = {
  [CurriculumFrameworkId.NG_NERDC]: {
    id: CurriculumFrameworkId.NG_NERDC,
    country: 'Nigeria',
    name: 'Nigerian Basic & Senior Secondary Education Curriculum (NERDC)',
    shortLabel: 'Nigeria (NERDC)',
    description:
      'Aligned to Primary 1–6, Junior Secondary (JSS 1–3), and Senior Secondary (SS 1–3) national schemes of work.',
    gradeAliases: {
      'Primary 1': 'Primary 1',
      'Primary 2': 'Primary 2',
      'Primary 3': 'Primary 3',
      'Primary 4': 'Primary 4',
      'Primary 5': 'Primary 5',
      'Primary 6': 'Primary 6',
      'JSS 1': 'JSS 1',
      'JSS 2': 'JSS 2',
      'JSS 3': 'JSS 3',
      'SS 1': 'SS 1',
      'SS 2': 'SS 2',
      'SS 3': 'SS 3',
    },
  },
  [CurriculumFrameworkId.UK_CAMBRIDGE]: {
    id: CurriculumFrameworkId.UK_CAMBRIDGE,
    country: 'United Kingdom / International',
    name: 'Cambridge & British National Curriculum',
    shortLabel: 'UK / Cambridge',
    description:
      'Key Stages 1–4 and Cambridge Primary / Lower Secondary / IGCSE subject pathways mapped across grades.',
    gradeAliases: {
      'Primary 1': 'Year 1 (Primary 1)',
      'Primary 2': 'Year 2 (Primary 2)',
      'Primary 3': 'Year 3 (Primary 3)',
      'Primary 4': 'Year 4 (Primary 4)',
      'Primary 5': 'Year 5 (Primary 5)',
      'Primary 6': 'Year 6 (Primary 6)',
      'JSS 1': 'Year 7 (Key Stage 3)',
      'JSS 2': 'Year 8 (Key Stage 3)',
      'JSS 3': 'Year 9 (Key Stage 3)',
      'SS 1': 'Year 10 (IGCSE 1)',
      'SS 2': 'Year 11 (IGCSE 2)',
      'SS 3': 'Year 12 (Sixth Form / AS)',
    },
  },
  [CurriculumFrameworkId.US_K12]: {
    id: CurriculumFrameworkId.US_K12,
    country: 'United States / North America',
    name: 'US K–12 Standards (Common Core & NGSS)',
    shortLabel: 'US K–12 Standards',
    description:
      'Elementary (Grades 1–6), Middle School (Grades 7–9), and High School (Grades 10–12) curriculum alignment.',
    gradeAliases: {
      'Primary 1': 'Grade 1',
      'Primary 2': 'Grade 2',
      'Primary 3': 'Grade 3',
      'Primary 4': 'Grade 4',
      'Primary 5': 'Grade 5',
      'Primary 6': 'Grade 6',
      'JSS 1': 'Grade 7 (Middle)',
      'JSS 2': 'Grade 8 (Middle)',
      'JSS 3': 'Grade 9 (Freshman)',
      'SS 1': 'Grade 10 (Sophomore)',
      'SS 2': 'Grade 11 (Junior)',
      'SS 3': 'Grade 12 (Senior)',
    },
  },
  [CurriculumFrameworkId.INTERNATIONAL_STEM]: {
    id: CurriculumFrameworkId.INTERNATIONAL_STEM,
    country: 'Global',
    name: 'International STEM & Inquiry Framework',
    shortLabel: 'International STEM',
    description:
      'Cross-border competency progression emphasizing applied mathematics, sciences, computing, and communication.',
    gradeAliases: {
      'Primary 1': 'Stage 1 (Grade 1)',
      'Primary 2': 'Stage 2 (Grade 2)',
      'Primary 3': 'Stage 3 (Grade 3)',
      'Primary 4': 'Stage 4 (Grade 4)',
      'Primary 5': 'Stage 5 (Grade 5)',
      'Primary 6': 'Stage 6 (Grade 6)',
      'JSS 1': 'Stage 7 (Lower Sec)',
      'JSS 2': 'Stage 8 (Lower Sec)',
      'JSS 3': 'Stage 9 (Lower Sec)',
      'SS 1': 'Stage 10 (Upper Sec)',
      'SS 2': 'Stage 11 (Upper Sec)',
      'SS 3': 'Stage 12 (Diploma)',
    },
  },
};

export function inferNormalizedGrade(rawGrade?: string): AcademicGradeLevel | '' {
  const clean = (rawGrade ?? '').trim().toLowerCase();
  if (!clean) return '';

  const directPrimary = clean.match(/(?:primary|pry|grade|year|stage|std)\s*([1-6])\b/);
  if (directPrimary) {
    return `Primary ${directPrimary[1]}` as AcademicGradeLevel;
  }
  const jssMatch = clean.match(/(?:jss|js)\s*([1-3])\b/);
  if (jssMatch) {
    return `JSS ${jssMatch[1]}` as AcademicGradeLevel;
  }
  const ssMatch = clean.match(/(?:sss|ss)\s*([1-3])\b/);
  if (ssMatch) {
    return `SS ${ssMatch[1]}` as AcademicGradeLevel;
  }
  const upperGrade = clean.match(/(?:grade|year|stage)\s*(7|8|9|10|11|12)\b/);
  if (upperGrade) {
    const n = Number(upperGrade[1]);
    if (n === 7) return 'JSS 1';
    if (n === 8) return 'JSS 2';
    if (n === 9) return 'JSS 3';
    if (n === 10) return 'SS 1';
    if (n === 11) return 'SS 2';
    if (n === 12) return 'SS 3';
  }
  return '';
}

export function getGradeDisplayLabel(
  gradeOrLevel: string,
  frameworkId: CurriculumFrameworkId
): string {
  const cfg = CURRICULUM_FRAMEWORKS[frameworkId];
  if (!cfg) return gradeOrLevel;
  return cfg.gradeAliases[gradeOrLevel] ?? gradeOrLevel;
}

export function getGradeStageSummary(gradeOrLevel: string): string {
  if (PRIMARY_GRADES.includes(gradeOrLevel as AcademicGradeLevel)) return 'Primary (Basic 1–6)';
  if (JSS_GRADES.includes(gradeOrLevel as AcademicGradeLevel)) return 'Junior Secondary (JSS 1–3)';
  if (SS_GRADES.includes(gradeOrLevel as AcademicGradeLevel)) return 'Senior Secondary (SS 1–3)';
  return 'Technology Skill Track';
}

export function slugifyCourseId(prefix: string, title: string): string {
  const core = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
  return `${prefix}_${core}`;
}

interface TechCourseSeedDef {
  id: string;
  code: string;
  title: string;
  category: TechCategory;
  description: string;
  levels?: string[];
  weeks?: number;
}

const TECH_COURSE_SEEDS: TechCourseSeedDef[] = [
  // 1. Programming and Software Development (18)
  {
    id: 'tech_prog_fundamentals',
    code: 'TECH-101',
    title: 'Computer Programming Fundamentals',
    category: TechCategory.PROGRAMMING_SOFTWARE,
    description: 'Core logic, variables, control flow, decomposition, and problem-solving patterns for new coders.',
    levels: ['Beginner', 'Primary 4', 'Primary 5', 'Primary 6', 'JSS 1', 'JSS 2', 'JSS 3'],
    weeks: 12,
  },
  {
    id: 'tech_prog_scratch',
    code: 'TECH-102',
    title: 'Scratch Programming',
    category: TechCategory.PROGRAMMING_SOFTWARE,
    description: 'Visual block-based coding to build interactive stories, animations, logic loops, and arcade games.',
    levels: ['Beginner', 'Intermediate', 'Primary 2', 'Primary 3', 'Primary 4', 'Primary 5', 'Primary 6', 'JSS 1'],
    weeks: 10,
  },
  {
    id: 'tech_prog_python',
    code: 'TECH-103',
    title: 'Python Programming',
    category: TechCategory.PROGRAMMING_SOFTWARE,
    description: 'Structured text programming with data types, functions, file I/O, OOP, and real-world scripting.',
    levels: ['Beginner', 'Intermediate', 'Advanced', 'JSS 1', 'JSS 2', 'JSS 3', 'SS 1', 'SS 2', 'SS 3'],
    weeks: 12,
  },
  {
    id: 'tech_prog_javascript',
    code: 'TECH-104',
    title: 'JavaScript Programming',
    category: TechCategory.PROGRAMMING_SOFTWARE,
    description: 'Modern ES6+ JavaScript, DOM manipulation, asynchronous workflows, and interactive browser logic.',
    levels: ['Beginner', 'Intermediate', 'Advanced', 'JSS 2', 'JSS 3', 'SS 1', 'SS 2', 'SS 3'],
    weeks: 12,
  },
  {
    id: 'tech_prog_java',
    code: 'TECH-105',
    title: 'Java Programming',
    category: TechCategory.PROGRAMMING_SOFTWARE,
    description: 'Strongly typed object-oriented Java programming, collections, exception handling, and core algorithms.',
    levels: ['Beginner', 'Intermediate', 'Advanced', 'SS 1', 'SS 2', 'SS 3'],
    weeks: 12,
  },
  {
    id: 'tech_prog_c',
    code: 'TECH-106',
    title: 'C Programming',
    category: TechCategory.PROGRAMMING_SOFTWARE,
    description: 'Procedural systems programming covering memory layout, pointers, structs, arrays, and compilation.',
    levels: ['Beginner', 'Intermediate', 'Advanced', 'SS 1', 'SS 2', 'SS 3'],
    weeks: 12,
  },
  {
    id: 'tech_prog_cpp',
    code: 'TECH-107',
    title: 'C++ Programming',
    category: TechCategory.PROGRAMMING_SOFTWARE,
    description: 'Object-oriented and competitive programming in C++ with STL containers, templates, and algorithmic thinking.',
    levels: ['Intermediate', 'Advanced', 'SS 1', 'SS 2', 'SS 3'],
    weeks: 12,
  },
  {
    id: 'tech_prog_html_css',
    code: 'TECH-108',
    title: 'HTML and CSS',
    category: TechCategory.PROGRAMMING_SOFTWARE,
    description: 'Semantic HTML5 markup, responsive CSS Flexbox/Grid layouts, accessibility, and styling fundamentals.',
    levels: ['Beginner', 'Intermediate', 'Primary 5', 'Primary 6', 'JSS 1', 'JSS 2', 'JSS 3', 'SS 1'],
    weeks: 8,
  },
  {
    id: 'tech_prog_frontend',
    code: 'TECH-109',
    title: 'Frontend Web Development',
    category: TechCategory.PROGRAMMING_SOFTWARE,
    description: 'Component-driven interfaces with React/TypeScript, state management, responsive UI, and REST consumption.',
    levels: ['Beginner', 'Intermediate', 'Advanced', 'JSS 3', 'SS 1', 'SS 2', 'SS 3'],
    weeks: 12,
  },
  {
    id: 'tech_prog_backend',
    code: 'TECH-110',
    title: 'Backend Development',
    category: TechCategory.PROGRAMMING_SOFTWARE,
    description: 'Server-side architectures, Node.js/Python APIs, authentication, validation, and data persistence.',
    levels: ['Intermediate', 'Advanced', 'SS 1', 'SS 2', 'SS 3'],
    weeks: 12,
  },
  {
    id: 'tech_prog_fullstack',
    code: 'TECH-111',
    title: 'Full-Stack Web Development',
    category: TechCategory.PROGRAMMING_SOFTWARE,
    description: 'End-to-end web engineering combining frontend components, backend APIs, databases, and cloud deployment.',
    levels: ['Beginner', 'Intermediate', 'Advanced', 'SS 1', 'SS 2', 'SS 3'],
    weeks: 16,
  },
  {
    id: 'tech_prog_mobile',
    code: 'TECH-112',
    title: 'Mobile Application Development',
    category: TechCategory.PROGRAMMING_SOFTWARE,
    description: 'Cross-platform mobile app design, navigation flows, device APIs, and local/cloud state syncing.',
    levels: ['Intermediate', 'Advanced', 'SS 1', 'SS 2', 'SS 3'],
    weeks: 12,
  },
  {
    id: 'tech_prog_se',
    code: 'TECH-113',
    title: 'Software Engineering',
    category: TechCategory.PROGRAMMING_SOFTWARE,
    description: 'System architecture, modular design, automated testing, code reviews, SDLC, and maintainable engineering.',
    levels: ['Intermediate', 'Advanced', 'SS 2', 'SS 3'],
    weeks: 12,
  },
  {
    id: 'tech_prog_game',
    code: 'TECH-114',
    title: 'Game Development',
    category: TechCategory.PROGRAMMING_SOFTWARE,
    description: 'Game loops, sprite physics, collision detection, level progression, and interactive audio-visual polish.',
    levels: ['Beginner', 'Intermediate', 'Advanced', 'Primary 5', 'Primary 6', 'JSS 1', 'JSS 2', 'JSS 3', 'SS 1'],
    weeks: 12,
  },
  {
    id: 'tech_prog_api',
    code: 'TECH-115',
    title: 'API Development and Integration',
    category: TechCategory.PROGRAMMING_SOFTWARE,
    description: 'Designing RESTful endpoints, webhooks, OAuth/API key flows, error handling, and third-party SDK wiring.',
    levels: ['Intermediate', 'Advanced', 'SS 1', 'SS 2', 'SS 3'],
    weeks: 10,
  },
  {
    id: 'tech_prog_database',
    code: 'TECH-116',
    title: 'Database Design and Management',
    category: TechCategory.PROGRAMMING_SOFTWARE,
    description: 'Relational normalization, SQL querying, NoSQL document modeling, indexing, and transactional safety.',
    levels: ['Beginner', 'Intermediate', 'Advanced', 'SS 1', 'SS 2', 'SS 3'],
    weeks: 10,
  },
  {
    id: 'tech_prog_git',
    code: 'TECH-117',
    title: 'Git and GitHub',
    category: TechCategory.PROGRAMMING_SOFTWARE,
    description: 'Version control workflows, branching, pull requests, merge conflict resolution, and team collaboration.',
    levels: ['Beginner', 'Intermediate', 'JSS 2', 'JSS 3', 'SS 1', 'SS 2', 'SS 3'],
    weeks: 6,
  },
  {
    id: 'tech_prog_python_apps',
    code: 'TECH-118',
    title: 'Python Application Development',
    category: TechCategory.PROGRAMMING_SOFTWARE,
    description: 'Building CLI tools, GUI utilities, automated workflows, and packaged web/desktop applications in Python.',
    levels: ['Intermediate', 'Advanced', 'SS 1', 'SS 2', 'SS 3'],
    weeks: 12,
  },

  // 2. Cybersecurity (11)
  {
    id: 'tech_sec_fundamentals',
    code: 'SEC-201',
    title: 'Cybersecurity Fundamentals',
    category: TechCategory.CYBERSECURITY,
    description: 'CIA triad, threat landscapes, cryptography basics, safe authentication, and defensive security mindset.',
    levels: ['Beginner', 'Intermediate', 'JSS 2', 'JSS 3', 'SS 1', 'SS 2', 'SS 3'],
    weeks: 10,
  },
  {
    id: 'tech_sec_network',
    code: 'SEC-202',
    title: 'Network Security',
    category: TechCategory.CYBERSECURITY,
    description: 'Firewalls, VPNs, network segmentation, packet inspection, TLS/SSL, and securing transport layers.',
    levels: ['Intermediate', 'Advanced', 'SS 1', 'SS 2', 'SS 3'],
    weeks: 12,
  },
  {
    id: 'tech_sec_ethical_hacking',
    code: 'SEC-203',
    title: 'Ethical Hacking',
    category: TechCategory.CYBERSECURITY,
    description: 'Authorized reconnaissance, vulnerability enumeration, OWASP Top 10 concepts, and responsible reporting.',
    levels: ['Intermediate', 'Advanced', 'SS 1', 'SS 2', 'SS 3'],
    weeks: 12,
  },
  {
    id: 'tech_sec_pentest',
    code: 'SEC-204',
    title: 'Penetration Testing',
    category: TechCategory.CYBERSECURITY,
    description: 'Structured security testing methodologies, exploitation validation in labs, and remediation documentation.',
    levels: ['Intermediate', 'Advanced', 'SS 2', 'SS 3'],
    weeks: 12,
  },
  {
    id: 'tech_sec_soc',
    code: 'SEC-205',
    title: 'Security Operations Centre (SOC) Analysis',
    category: TechCategory.CYBERSECURITY,
    description: 'Log monitoring, SIEM alert triage, indicators of compromise, and Tier-1/Tier-2 analyst workflows.',
    levels: ['Intermediate', 'Advanced', 'SS 2', 'SS 3'],
    weeks: 12,
  },
  {
    id: 'tech_sec_threat_ir',
    code: 'SEC-206',
    title: 'Threat Detection and Incident Response',
    category: TechCategory.CYBERSECURITY,
    description: 'Playbook execution, containment strategies, root-cause triage, and post-incident recovery reviews.',
    levels: ['Intermediate', 'Advanced', 'SS 2', 'SS 3'],
    weeks: 10,
  },
  {
    id: 'tech_sec_forensics',
    code: 'SEC-207',
    title: 'Digital Forensics',
    category: TechCategory.CYBERSECURITY,
    description: 'Evidence preservation, disk/memory artifact inspection, timeline reconstruction, and chain-of-custody basics.',
    levels: ['Intermediate', 'Advanced', 'SS 2', 'SS 3'],
    weeks: 10,
  },
  {
    id: 'tech_sec_iam',
    code: 'SEC-208',
    title: 'Identity and Access Management',
    category: TechCategory.CYBERSECURITY,
    description: 'RBAC/ABAC governance, MFA, SSO, OAuth2/OIDC, and least-privilege identity lifecycles.',
    levels: ['Intermediate', 'Advanced', 'SS 1', 'SS 2', 'SS 3'],
    weeks: 8,
  },
  {
    id: 'tech_sec_endpoint',
    code: 'SEC-209',
    title: 'Endpoint Security',
    category: TechCategory.CYBERSECURITY,
    description: 'Device hardening, EDR telemetry, patch hygiene, malware containment, and OS security baselines.',
    levels: ['Intermediate', 'Advanced', 'SS 1', 'SS 2', 'SS 3'],
    weeks: 8,
  },
  {
    id: 'tech_sec_cloud',
    code: 'SEC-210',
    title: 'Cloud Security',
    category: TechCategory.CYBERSECURITY,
    description: 'Shared responsibility models, cloud IAM, bucket/database posture management, and secrets protection.',
    levels: ['Intermediate', 'Advanced', 'SS 2', 'SS 3'],
    weeks: 10,
  },
  {
    id: 'tech_sec_awareness',
    code: 'SEC-211',
    title: 'Security Awareness',
    category: TechCategory.CYBERSECURITY,
    description: 'Phishing defense, password hygiene, digital safety, social engineering recognition, and safe online habits.',
    levels: ['Beginner', 'Primary 4', 'Primary 5', 'Primary 6', 'JSS 1', 'JSS 2', 'JSS 3', 'SS 1'],
    weeks: 6,
  },

  // 3. Networking and IT Support (13)
  {
    id: 'tech_it_computer_fund',
    code: 'NET-301',
    title: 'Computer Fundamentals',
    category: TechCategory.NETWORKING_IT_SUPPORT,
    description: 'Hardware components, input/output systems, storage, file management, and everyday productivity fluency.',
    levels: ['Beginner', 'Primary 1', 'Primary 2', 'Primary 3', 'Primary 4', 'Primary 5', 'Primary 6', 'JSS 1'],
    weeks: 8,
  },
  {
    id: 'tech_it_hardware_maint',
    code: 'NET-302',
    title: 'Computer Hardware and Maintenance',
    category: TechCategory.NETWORKING_IT_SUPPORT,
    description: 'PC architecture, CPUs, RAM, storage upgrades, thermal care, ESD safety, and preventive servicing.',
    levels: ['Beginner', 'Intermediate', 'JSS 1', 'JSS 2', 'JSS 3', 'SS 1', 'SS 2'],
    weeks: 10,
  },
  {
    id: 'tech_it_repairs_diag',
    code: 'NET-303',
    title: 'Computer Repairs and Diagnostics',
    category: TechCategory.NETWORKING_IT_SUPPORT,
    description: 'POST error isolation, component testing, laptop/desktop disassembly, and structured fault repair.',
    levels: ['Intermediate', 'Advanced', 'JSS 3', 'SS 1', 'SS 2', 'SS 3'],
    weeks: 10,
  },
  {
    id: 'tech_it_os',
    code: 'NET-304',
    title: 'Operating Systems',
    category: TechCategory.NETWORKING_IT_SUPPORT,
    description: 'Processes, file systems, memory management, bootloaders, and multi-OS installation and configuration.',
    levels: ['Beginner', 'Intermediate', 'JSS 2', 'JSS 3', 'SS 1', 'SS 2', 'SS 3'],
    weeks: 10,
  },
  {
    id: 'tech_it_support_fund',
    code: 'NET-305',
    title: 'IT Support Fundamentals',
    category: TechCategory.NETWORKING_IT_SUPPORT,
    description: 'Helpdesk ticketing, systematic triage, customer communication, remote diagnostics, and documentation.',
    levels: ['Beginner', 'Intermediate', 'JSS 3', 'SS 1', 'SS 2', 'SS 3'],
    weeks: 10,
  },
  {
    id: 'tech_it_networking',
    code: 'NET-306',
    title: 'Computer Networking',
    category: TechCategory.NETWORKING_IT_SUPPORT,
    description: 'OSI & TCP/IP models, IP addressing, subnetting, DNS, DHCP, routing, and LAN/Wi-Fi topologies.',
    levels: ['Beginner', 'Intermediate', 'Advanced', 'JSS 3', 'SS 1', 'SS 2', 'SS 3'],
    weeks: 12,
  },
  {
    id: 'tech_it_network_admin',
    code: 'NET-307',
    title: 'Network Administration',
    category: TechCategory.NETWORKING_IT_SUPPORT,
    description: 'Switch VLANs, router configuration, bandwidth monitoring, fault isolation, and office network reliability.',
    levels: ['Intermediate', 'Advanced', 'SS 1', 'SS 2', 'SS 3'],
    weeks: 12,
  },
  {
    id: 'tech_it_sysadmin',
    code: 'NET-308',
    title: 'System Administration',
    category: TechCategory.NETWORKING_IT_SUPPORT,
    description: 'User directory management, automated backups, service orchestration, patching, and server uptime.',
    levels: ['Intermediate', 'Advanced', 'SS 1', 'SS 2', 'SS 3'],
    weeks: 12,
  },
  {
    id: 'tech_it_troubleshooting',
    code: 'NET-309',
    title: 'Troubleshooting and Technical Support',
    category: TechCategory.NETWORKING_IT_SUPPORT,
    description: 'Root-cause elimination frameworks for hardware, driver, connectivity, and application failures.',
    levels: ['Beginner', 'Intermediate', 'JSS 2', 'JSS 3', 'SS 1', 'SS 2'],
    weeks: 8,
  },
  {
    id: 'tech_it_windows',
    code: 'NET-310',
    title: 'Windows Administration',
    category: TechCategory.NETWORKING_IT_SUPPORT,
    description: 'Active Directory essentials, Group Policy, PowerShell basics, storage spaces, and Windows server roles.',
    levels: ['Intermediate', 'Advanced', 'SS 1', 'SS 2', 'SS 3'],
    weeks: 10,
  },
  {
    id: 'tech_it_linux',
    code: 'NET-311',
    title: 'Linux Fundamentals',
    category: TechCategory.NETWORKING_IT_SUPPORT,
    description: 'Bash shell navigation, file permissions, systemd services, package management, and SSH administration.',
    levels: ['Beginner', 'Intermediate', 'JSS 3', 'SS 1', 'SS 2', 'SS 3'],
    weeks: 10,
  },
  {
    id: 'tech_it_google_workspace',
    code: 'NET-312',
    title: 'Google Workspace Administration',
    category: TechCategory.NETWORKING_IT_SUPPORT,
    description: 'Domain onboarding, organizational units, Classroom/Drive governance, email security, and user provisioning.',
    levels: ['Beginner', 'Intermediate', 'SS 1', 'SS 2', 'SS 3'],
    weeks: 8,
  },
  {
    id: 'tech_it_cloud_fund',
    code: 'NET-313',
    title: 'Cloud Computing Fundamentals',
    category: TechCategory.NETWORKING_IT_SUPPORT,
    description: 'IaaS/PaaS/SaaS concepts, virtual machines, cloud storage, serverless basics, and cost awareness.',
    levels: ['Beginner', 'Intermediate', 'SS 1', 'SS 2', 'SS 3'],
    weeks: 10,
  },

  // 4. Graphics Design and Digital Media (10)
  {
    id: 'tech_des_fundamentals',
    code: 'DES-401',
    title: 'Graphics Design Fundamentals',
    category: TechCategory.GRAPHICS_DIGITAL_MEDIA,
    description: 'Visual hierarchy, typography, color theory, grids, composition, and print/digital export standards.',
    levels: ['Beginner', 'Intermediate', 'Primary 5', 'Primary 6', 'JSS 1', 'JSS 2', 'JSS 3', 'SS 1'],
    weeks: 10,
  },
  {
    id: 'tech_des_photoshop',
    code: 'DES-402',
    title: 'Adobe Photoshop',
    category: TechCategory.GRAPHICS_DIGITAL_MEDIA,
    description: 'Non-destructive layer masking, photo retouching, compositing, color grading, and promotional artwork.',
    levels: ['Beginner', 'Intermediate', 'Advanced', 'JSS 2', 'JSS 3', 'SS 1', 'SS 2', 'SS 3'],
    weeks: 10,
  },
  {
    id: 'tech_des_illustrator',
    code: 'DES-403',
    title: 'Adobe Illustrator',
    category: TechCategory.GRAPHICS_DIGITAL_MEDIA,
    description: 'Precision vector Bezier illustration, logo marks, icon systems, and scalable SVG/print typography.',
    levels: ['Beginner', 'Intermediate', 'Advanced', 'JSS 3', 'SS 1', 'SS 2', 'SS 3'],
    weeks: 10,
  },
  {
    id: 'tech_des_canva',
    code: 'DES-404',
    title: 'Canva Design',
    category: TechCategory.GRAPHICS_DIGITAL_MEDIA,
    description: 'Rapid visual communication for presentations, posters, brand kits, infographics, and social media.',
    levels: ['Beginner', 'Primary 4', 'Primary 5', 'Primary 6', 'JSS 1', 'JSS 2', 'JSS 3', 'SS 1'],
    weeks: 6,
  },
  {
    id: 'tech_des_uiux',
    code: 'DES-405',
    title: 'UI/UX Design',
    category: TechCategory.GRAPHICS_DIGITAL_MEDIA,
    description: 'User research, wireframing, design systems, interactive prototyping, and usability testing in Figma.',
    levels: ['Beginner', 'Intermediate', 'Advanced', 'JSS 3', 'SS 1', 'SS 2', 'SS 3'],
    weeks: 12,
  },
  {
    id: 'tech_des_video',
    code: 'DES-406',
    title: 'Video Editing',
    category: TechCategory.GRAPHICS_DIGITAL_MEDIA,
    description: 'Timeline storytelling, pacing, audio mixing, color correction, subtitles, and multi-format rendering.',
    levels: ['Beginner', 'Intermediate', 'JSS 1', 'JSS 2', 'JSS 3', 'SS 1', 'SS 2'],
    weeks: 10,
  },
  {
    id: 'tech_des_motion',
    code: 'DES-407',
    title: 'Motion Graphics',
    category: TechCategory.GRAPHICS_DIGITAL_MEDIA,
    description: 'Keyframe easing, kinetic typography, explainer titles, transitions, and broadcast motion packages.',
    levels: ['Intermediate', 'Advanced', 'SS 1', 'SS 2', 'SS 3'],
    weeks: 10,
  },
  {
    id: 'tech_des_animation',
    code: 'DES-408',
    title: 'Animation',
    category: TechCategory.GRAPHICS_DIGITAL_MEDIA,
    description: '12 principles of animation, character rigging, storyboarding, and frame-by-frame / digital motion.',
    levels: ['Beginner', 'Intermediate', 'Primary 5', 'Primary 6', 'JSS 1', 'JSS 2', 'JSS 3', 'SS 1'],
    weeks: 12,
  },
  {
    id: 'tech_des_illustration',
    code: 'DES-409',
    title: 'Digital Illustration',
    category: TechCategory.GRAPHICS_DIGITAL_MEDIA,
    description: 'Perspective sketching, digital brushes, shading, lighting studies, and editorial character art.',
    levels: ['Beginner', 'Intermediate', 'JSS 1', 'JSS 2', 'JSS 3', 'SS 1', 'SS 2'],
    weeks: 10,
  },
  {
    id: 'tech_des_branding',
    code: 'DES-410',
    title: 'Branding and Visual Communication',
    category: TechCategory.GRAPHICS_DIGITAL_MEDIA,
    description: 'Brand strategy, visual identity systems, style guidelines, packaging mockups, and creative direction.',
    levels: ['Intermediate', 'Advanced', 'SS 1', 'SS 2', 'SS 3'],
    weeks: 10,
  },

  // 5. Data and Artificial Intelligence (10)
  {
    id: 'tech_data_literacy',
    code: 'DAI-501',
    title: 'Data Literacy',
    category: TechCategory.DATA_AI,
    description: 'Reading tables and charts critically, spot checking data quality, averages, and evidence-backed reasoning.',
    levels: ['Beginner', 'Primary 5', 'Primary 6', 'JSS 1', 'JSS 2', 'JSS 3'],
    weeks: 8,
  },
  {
    id: 'tech_data_analysis',
    code: 'DAI-502',
    title: 'Data Analysis',
    category: TechCategory.DATA_AI,
    description: 'Cleaning datasets, exploratory analysis, cohort metrics, hypothesis testing, and executive storytelling.',
    levels: ['Beginner', 'Intermediate', 'Advanced', 'JSS 3', 'SS 1', 'SS 2', 'SS 3'],
    weeks: 12,
  },
  {
    id: 'tech_data_excel',
    code: 'DAI-503',
    title: 'Microsoft Excel',
    category: TechCategory.DATA_AI,
    description: 'Formulas, XLOOKUP, PivotTables, conditional formatting, data cleaning, and interactive dashboard reporting.',
    levels: ['Beginner', 'Intermediate', 'Advanced', 'JSS 1', 'JSS 2', 'JSS 3', 'SS 1', 'SS 2', 'SS 3'],
    weeks: 8,
  },
  {
    id: 'tech_data_python',
    code: 'DAI-504',
    title: 'Python for Data Analysis',
    category: TechCategory.DATA_AI,
    description: 'Working with Pandas, NumPy, Jupyter notebooks, CSV/API ingestion, and statistical transformations.',
    levels: ['Intermediate', 'Advanced', 'SS 1', 'SS 2', 'SS 3'],
    weeks: 12,
  },
  {
    id: 'tech_data_viz',
    code: 'DAI-505',
    title: 'Data Visualisation',
    category: TechCategory.DATA_AI,
    description: 'Selecting honest chart forms, Matplotlib/BI dashboards, color accessibility, and narrative clarity.',
    levels: ['Beginner', 'Intermediate', 'JSS 3', 'SS 1', 'SS 2', 'SS 3'],
    weeks: 8,
  },
  {
    id: 'tech_ai_fundamentals',
    code: 'DAI-506',
    title: 'Artificial Intelligence Fundamentals',
    category: TechCategory.DATA_AI,
    description: 'How intelligent systems learn from data, search/decision trees, neural intuition, ethics, and safety.',
    levels: ['Beginner', 'Intermediate', 'JSS 1', 'JSS 2', 'JSS 3', 'SS 1', 'SS 2', 'SS 3'],
    weeks: 10,
  },
  {
    id: 'tech_ai_genai',
    code: 'DAI-507',
    title: 'Generative AI',
    category: TechCategory.DATA_AI,
    description: 'Large language models, multimodal synthesis, retrieval workflows, verification, and responsible AI use.',
    levels: ['Beginner', 'Intermediate', 'JSS 3', 'SS 1', 'SS 2', 'SS 3'],
    weeks: 8,
  },
  {
    id: 'tech_ai_prompt_eng',
    code: 'DAI-508',
    title: 'Prompt Engineering',
    category: TechCategory.DATA_AI,
    description: 'Structured prompting, few-shot specifications, evaluation rubrics, and reliable system instructions.',
    levels: ['Beginner', 'Intermediate', 'JSS 2', 'JSS 3', 'SS 1', 'SS 2', 'SS 3'],
    weeks: 6,
  },
  {
    id: 'tech_ai_ml',
    code: 'DAI-509',
    title: 'Machine Learning Fundamentals',
    category: TechCategory.DATA_AI,
    description: 'Supervised vs unsupervised learning, regression, classification, train/test splits, and evaluation metrics.',
    levels: ['Intermediate', 'Advanced', 'SS 1', 'SS 2', 'SS 3'],
    weeks: 12,
  },
  {
    id: 'tech_ai_app_dev',
    code: 'DAI-510',
    title: 'AI Application Development',
    category: TechCategory.DATA_AI,
    description: 'Building production AI apps with Gemini/LLM SDKs, structured JSON outputs, tool calling, and guardrails.',
    levels: ['Intermediate', 'Advanced', 'SS 2', 'SS 3'],
    weeks: 12,
  },

  // 6. Emerging Technologies (8)
  {
    id: 'tech_em_robotics',
    code: 'EMG-601',
    title: 'Robotics',
    category: TechCategory.EMERGING_TECH,
    description: 'Sensors, actuators, microcontrollers, mechanical assemblies, autonomous navigation, and robotics coding.',
    levels: ['Beginner', 'Intermediate', 'Advanced', 'Primary 4', 'Primary 5', 'Primary 6', 'JSS 1', 'JSS 2', 'JSS 3', 'SS 1'],
    weeks: 12,
  },
  {
    id: 'tech_em_iot',
    code: 'EMG-602',
    title: 'Internet of Things (IoT)',
    category: TechCategory.EMERGING_TECH,
    description: 'Connected edge devices, ESP32/Arduino telemetry, MQTT/HTTP protocols, and smart automation labs.',
    levels: ['Beginner', 'Intermediate', 'JSS 3', 'SS 1', 'SS 2', 'SS 3'],
    weeks: 12,
  },
  {
    id: 'tech_em_blockchain',
    code: 'EMG-603',
    title: 'Blockchain Fundamentals',
    category: TechCategory.EMERGING_TECH,
    description: 'Cryptographic hashing, distributed ledgers, consensus mechanisms, wallets, and decentralized architecture.',
    levels: ['Beginner', 'Intermediate', 'SS 1', 'SS 2', 'SS 3'],
    weeks: 8,
  },
  {
    id: 'tech_em_web3',
    code: 'EMG-604',
    title: 'Web3 Development',
    category: TechCategory.EMERGING_TECH,
    description: 'Decentralized app frontends, wallet integrations, RPC providers, and on-chain state synchronization.',
    levels: ['Intermediate', 'Advanced', 'SS 2', 'SS 3'],
    weeks: 12,
  },
  {
    id: 'tech_em_smart_contracts',
    code: 'EMG-605',
    title: 'Smart Contracts',
    category: TechCategory.EMERGING_TECH,
    description: 'Solidity syntax, token standards, gas optimization, unit testing, and contract security auditing basics.',
    levels: ['Intermediate', 'Advanced', 'SS 2', 'SS 3'],
    weeks: 12,
  },
  {
    id: 'tech_em_cloud_infra',
    code: 'EMG-606',
    title: 'Cloud Infrastructure',
    category: TechCategory.EMERGING_TECH,
    description: 'VPC networking, load balancing, managed databases, containers, and scalable infrastructure architecture.',
    levels: ['Intermediate', 'Advanced', 'SS 2', 'SS 3'],
    weeks: 12,
  },
  {
    id: 'tech_em_devops',
    code: 'EMG-607',
    title: 'DevOps Fundamentals',
    category: TechCategory.EMERGING_TECH,
    description: 'CI/CD pipelines, Docker containers, automated testing, observability, and reliable release workflows.',
    levels: ['Intermediate', 'Advanced', 'SS 2', 'SS 3'],
    weeks: 12,
  },
  {
    id: 'tech_em_3d_modelling',
    code: 'EMG-608',
    title: '3D Design and Modelling',
    category: TechCategory.EMERGING_TECH,
    description: 'Mesh topology, sculpting, lighting, PBR materials, and 3D printing / game-ready asset exports.',
    levels: ['Beginner', 'Intermediate', 'Primary 5', 'Primary 6', 'JSS 1', 'JSS 2', 'JSS 3', 'SS 1', 'SS 2'],
    weeks: 10,
  },
];

interface AcademicCourseSeedDef {
  id: string;
  code: string;
  title: string;
  category: string;
  description: string;
  nerdcGrades: AcademicGradeLevel[];
  internationalGrades: AcademicGradeLevel[];
  frameworks: CurriculumFrameworkId[];
  legacySubject: Subject;
}

const ALL_FRAMEWORKS: CurriculumFrameworkId[] = [
  CurriculumFrameworkId.NG_NERDC,
  CurriculumFrameworkId.UK_CAMBRIDGE,
  CurriculumFrameworkId.US_K12,
  CurriculumFrameworkId.INTERNATIONAL_STEM,
];

const ACADEMIC_COURSE_SEEDS: AcademicCourseSeedDef[] = [
  {
    id: 'acad_mathematics',
    code: 'MTH-100',
    title: 'Mathematics',
    category: 'Core Sciences & Mathematics',
    description: 'Number sense, algebra, geometry, mensuration, trigonometry, statistics, and problem-solving fluency.',
    nerdcGrades: [...ACADEMIC_GRADES],
    internationalGrades: [...ACADEMIC_GRADES],
    frameworks: ALL_FRAMEWORKS,
    legacySubject: Subject.MATHEMATICS,
  },
  {
    id: 'acad_english',
    code: 'ENG-101',
    title: 'English Language',
    category: 'Languages & Communication',
    description: 'Reading comprehension, grammar mastery, composition, oral fluency, and analytical writing.',
    nerdcGrades: [...ACADEMIC_GRADES],
    internationalGrades: [...ACADEMIC_GRADES],
    frameworks: ALL_FRAMEWORKS,
    legacySubject: Subject.MATHEMATICS,
  },
  {
    id: 'acad_basic_science',
    code: 'BSC-102',
    title: 'Basic Science',
    category: 'Core Sciences & Mathematics',
    description: 'Integrated life, physical, and earth science investigations building scientific inquiry for Basic 1–9.',
    nerdcGrades: [...PRIMARY_GRADES, ...JSS_GRADES],
    internationalGrades: [...PRIMARY_GRADES, ...JSS_GRADES],
    frameworks: ALL_FRAMEWORKS,
    legacySubject: Subject.MATHEMATICS,
  },
  {
    id: 'acad_basic_tech',
    code: 'BTC-103',
    title: 'Basic Technology',
    category: 'Applied & Technical Studies',
    description: 'Technical drawing, workshop safety, materials, simple machines, electricity, and applied craft.',
    nerdcGrades: ['Primary 4', 'Primary 5', 'Primary 6', ...JSS_GRADES],
    internationalGrades: ['Primary 4', 'Primary 5', 'Primary 6', ...JSS_GRADES],
    frameworks: [CurriculumFrameworkId.NG_NERDC, CurriculumFrameworkId.INTERNATIONAL_STEM],
    legacySubject: Subject.TECHNOLOGY,
  },
  {
    id: 'acad_social_studies',
    code: 'SOC-104',
    title: 'Social Studies',
    category: 'Humanities & Civic Education',
    description: 'Community life, culture, citizenship, trade, environmental stewardship, and social institutions.',
    nerdcGrades: [...PRIMARY_GRADES, ...JSS_GRADES],
    internationalGrades: [...PRIMARY_GRADES, ...JSS_GRADES],
    frameworks: ALL_FRAMEWORKS,
    legacySubject: Subject.MATHEMATICS,
  },
  {
    id: 'acad_civic_ed',
    code: 'CIV-105',
    title: 'Civic Education',
    category: 'Humanities & Civic Education',
    description: 'Rights, responsibilities, rule of law, national values, democratic governance, and community service.',
    nerdcGrades: [...ACADEMIC_GRADES],
    internationalGrades: [...PRIMARY_GRADES, ...JSS_GRADES, ...SS_GRADES],
    frameworks: [CurriculumFrameworkId.NG_NERDC, CurriculumFrameworkId.US_K12, CurriculumFrameworkId.INTERNATIONAL_STEM],
    legacySubject: Subject.MATHEMATICS,
  },
  {
    id: 'acad_computer_studies',
    code: 'CMP-106',
    title: 'Computer Studies / Digital Literacy',
    category: 'Applied & Technical Studies',
    description: 'Academic computing syllabus covering hardware, software, spreadsheets, logic, algorithms, and e-safety.',
    nerdcGrades: [...ACADEMIC_GRADES],
    internationalGrades: [...ACADEMIC_GRADES],
    frameworks: ALL_FRAMEWORKS,
    legacySubject: Subject.TECHNOLOGY,
  },
  {
    id: 'acad_agric_science',
    code: 'AGR-107',
    title: 'Agricultural Science',
    category: 'Applied & Technical Studies',
    description: 'Soil science, crop production, animal husbandry, agribusiness, and sustainable food systems.',
    nerdcGrades: ['Primary 4', 'Primary 5', 'Primary 6', ...JSS_GRADES, ...SS_GRADES],
    internationalGrades: [...JSS_GRADES, ...SS_GRADES],
    frameworks: [CurriculumFrameworkId.NG_NERDC, CurriculumFrameworkId.INTERNATIONAL_STEM],
    legacySubject: Subject.MATHEMATICS,
  },
  {
    id: 'acad_phe',
    code: 'PHE-108',
    title: 'Physical and Health Education',
    category: 'Health, Arts & Vocational',
    description: 'Personal hygiene, nutrition, fitness foundations, first aid, athletics, and team sports.',
    nerdcGrades: [...ACADEMIC_GRADES],
    internationalGrades: [...ACADEMIC_GRADES],
    frameworks: ALL_FRAMEWORKS,
    legacySubject: Subject.MATHEMATICS,
  },
  {
    id: 'acad_creative_arts',
    code: 'ART-109',
    title: 'Creative Arts / Cultural and Creative Arts',
    category: 'Health, Arts & Vocational',
    description: 'Visual drawing, craft, music fundamentals, drama, cultural heritage, and design composition.',
    nerdcGrades: [...PRIMARY_GRADES, ...JSS_GRADES, ...SS_GRADES],
    internationalGrades: [...ACADEMIC_GRADES],
    frameworks: ALL_FRAMEWORKS,
    legacySubject: Subject.TECHNOLOGY,
  },
  {
    id: 'acad_home_econ',
    code: 'HEC-110',
    title: 'Home Economics',
    category: 'Health, Arts & Vocational',
    description: 'Family resource management, food nutrition, textiles, home safety, and personal stewardship.',
    nerdcGrades: ['Primary 4', 'Primary 5', 'Primary 6', ...JSS_GRADES, ...SS_GRADES],
    internationalGrades: [...JSS_GRADES],
    frameworks: [CurriculumFrameworkId.NG_NERDC, CurriculumFrameworkId.UK_CAMBRIDGE],
    legacySubject: Subject.MATHEMATICS,
  },
  {
    id: 'acad_business_studies',
    code: 'BUS-111',
    title: 'Business Studies',
    category: 'Commercial & Business',
    description: 'Office practice, commerce basics, bookkeeping foundations, entrepreneurship, and keyboarding.',
    nerdcGrades: [...JSS_GRADES],
    internationalGrades: [...JSS_GRADES, ...SS_GRADES],
    frameworks: ALL_FRAMEWORKS,
    legacySubject: Subject.MATHEMATICS,
  },
  {
    id: 'acad_crs',
    code: 'CRS-112',
    title: 'Christian Religious Studies',
    category: 'Religion & Moral Studies',
    description: 'Biblical narratives, moral principles, leadership ethics, and community values across grade stages.',
    nerdcGrades: [...ACADEMIC_GRADES],
    internationalGrades: [...ACADEMIC_GRADES],
    frameworks: [CurriculumFrameworkId.NG_NERDC, CurriculumFrameworkId.UK_CAMBRIDGE],
    legacySubject: Subject.MATHEMATICS,
  },
  {
    id: 'acad_irs',
    code: 'IRS-113',
    title: 'Islamic Religious Studies',
    category: 'Religion & Moral Studies',
    description: 'Quranic teachings, Hadith, moral character, Islamic history, and civic ethics.',
    nerdcGrades: [...ACADEMIC_GRADES],
    internationalGrades: [...ACADEMIC_GRADES],
    frameworks: [CurriculumFrameworkId.NG_NERDC, CurriculumFrameworkId.UK_CAMBRIDGE],
    legacySubject: Subject.MATHEMATICS,
  },
  {
    id: 'acad_nigerian_languages',
    code: 'NGL-114',
    title: 'Nigerian Languages',
    category: 'Languages & Communication',
    description: 'Hausa, Igbo, and Yoruba orthography, reading, oral literature, and cultural expression.',
    nerdcGrades: [...ACADEMIC_GRADES],
    internationalGrades: [],
    frameworks: [CurriculumFrameworkId.NG_NERDC],
    legacySubject: Subject.MATHEMATICS,
  },
  {
    id: 'acad_french',
    code: 'FRN-115',
    title: 'French',
    category: 'Languages & Communication',
    description: 'Conversational French, vocabulary, grammar structures, listening comprehension, and written dialogue.',
    nerdcGrades: ['Primary 4', 'Primary 5', 'Primary 6', ...JSS_GRADES, ...SS_GRADES],
    internationalGrades: [...PRIMARY_GRADES, ...JSS_GRADES, ...SS_GRADES],
    frameworks: ALL_FRAMEWORKS,
    legacySubject: Subject.MATHEMATICS,
  },
  {
    id: 'acad_geography',
    code: 'GEO-116',
    title: 'Geography',
    category: 'Humanities & Civic Education',
    description: 'Map reading, physical landforms, climate systems, population dynamics, and regional development.',
    nerdcGrades: [...SS_GRADES],
    internationalGrades: ['Primary 4', 'Primary 5', 'Primary 6', ...JSS_GRADES, ...SS_GRADES],
    frameworks: ALL_FRAMEWORKS,
    legacySubject: Subject.MATHEMATICS,
  },
  {
    id: 'acad_history',
    code: 'HIS-117',
    title: 'History',
    category: 'Humanities & Civic Education',
    description: 'Historical inquiry, Nigerian & world civilizations, primary sources, and modern nation-building.',
    nerdcGrades: ['Primary 4', 'Primary 5', 'Primary 6', ...JSS_GRADES, ...SS_GRADES],
    internationalGrades: [...PRIMARY_GRADES, ...JSS_GRADES, ...SS_GRADES],
    frameworks: ALL_FRAMEWORKS,
    legacySubject: Subject.MATHEMATICS,
  },
  {
    id: 'acad_biology',
    code: 'BIO-201',
    title: 'Biology',
    category: 'Core Sciences & Mathematics',
    description: 'Cellular biology, genetics, ecology, plant & human physiology, and laboratory practical investigations.',
    nerdcGrades: [...SS_GRADES],
    internationalGrades: ['JSS 2', 'JSS 3', ...SS_GRADES],
    frameworks: ALL_FRAMEWORKS,
    legacySubject: Subject.MATHEMATICS,
  },
  {
    id: 'acad_chemistry',
    code: 'CHM-202',
    title: 'Chemistry',
    category: 'Core Sciences & Mathematics',
    description: 'Atomic structure, stoichiometry, chemical bonding, equilibria, organic chemistry, and titration labs.',
    nerdcGrades: [...SS_GRADES],
    internationalGrades: ['JSS 2', 'JSS 3', ...SS_GRADES],
    frameworks: ALL_FRAMEWORKS,
    legacySubject: Subject.MATHEMATICS,
  },
  {
    id: 'acad_physics',
    code: 'PHY-203',
    title: 'Physics',
    category: 'Core Sciences & Mathematics',
    description: 'Mechanics, waves, optics, electricity, magnetism, electronics, and quantitative lab analysis.',
    nerdcGrades: [...SS_GRADES],
    internationalGrades: ['JSS 2', 'JSS 3', ...SS_GRADES],
    frameworks: ALL_FRAMEWORKS,
    legacySubject: Subject.MATHEMATICS,
  },
  {
    id: 'acad_economics',
    code: 'ECO-204',
    title: 'Economics',
    category: 'Commercial & Business',
    description: 'Microeconomics, demand/supply, market structures, national income, banking, and public finance.',
    nerdcGrades: [...SS_GRADES],
    internationalGrades: [...SS_GRADES],
    frameworks: ALL_FRAMEWORKS,
    legacySubject: Subject.MATHEMATICS,
  },
  {
    id: 'acad_literature',
    code: 'LIT-205',
    title: 'Literature in English',
    category: 'Languages & Communication',
    description: 'Critical analysis of African & international prose, poetry, drama, and literary devices.',
    nerdcGrades: [...SS_GRADES],
    internationalGrades: ['JSS 3', ...SS_GRADES],
    frameworks: ALL_FRAMEWORKS,
    legacySubject: Subject.MATHEMATICS,
  },
  {
    id: 'acad_government',
    code: 'GOV-206',
    title: 'Government',
    category: 'Humanities & Civic Education',
    description: 'Political institutions, constitutionalism, federalism, public administration, and international bodies.',
    nerdcGrades: [...SS_GRADES],
    internationalGrades: [...SS_GRADES],
    frameworks: [CurriculumFrameworkId.NG_NERDC, CurriculumFrameworkId.US_K12, CurriculumFrameworkId.UK_CAMBRIDGE],
    legacySubject: Subject.MATHEMATICS,
  },
  {
    id: 'acad_accounting',
    code: 'ACC-207',
    title: 'Financial Accounting',
    category: 'Commercial & Business',
    description: 'Double-entry ledgers, trial balances, final accounts, cash flow statements, and company accounting.',
    nerdcGrades: [...SS_GRADES],
    internationalGrades: [...SS_GRADES],
    frameworks: [CurriculumFrameworkId.NG_NERDC, CurriculumFrameworkId.UK_CAMBRIDGE],
    legacySubject: Subject.MATHEMATICS,
  },
  {
    id: 'acad_further_math',
    code: 'FMT-208',
    title: 'Further Mathematics',
    category: 'Core Sciences & Mathematics',
    description: 'Pure calculus, vectors, matrices, mechanics, and advanced probability for engineering & STEM tracks.',
    nerdcGrades: [...SS_GRADES],
    internationalGrades: [...SS_GRADES],
    frameworks: ALL_FRAMEWORKS,
    legacySubject: Subject.MATHEMATICS,
  },
  {
    id: 'acad_commerce',
    code: 'COM-209',
    title: 'Commerce',
    category: 'Commercial & Business',
    description: 'Trade channels, logistics, insurance, banking instruments, e-commerce, and commercial law basics.',
    nerdcGrades: [...SS_GRADES],
    internationalGrades: [...SS_GRADES],
    frameworks: [CurriculumFrameworkId.NG_NERDC, CurriculumFrameworkId.UK_CAMBRIDGE],
    legacySubject: Subject.MATHEMATICS,
  },
];

export const DEFAULT_DURATION_MONTH_OPTIONS = [3, 6, 9, 12];

export function getCourseDurationConfig(course?: Partial<CatalogCourse> | null): {
  availableDurationMonths: number[];
  defaultDurationMonths: number;
  recommendedSessionsPerWeek: number;
  expectedHoursPerWeek: number;
} {
  const rawOptions = Array.isArray(course?.availableDurationMonths)
    ? course.availableDurationMonths.filter(
        (m) => typeof m === 'number' && Number.isFinite(m) && m >= 1 && m <= 36
      )
    : [];
  const availableDurationMonths =
    rawOptions.length > 0
      ? Array.from(new Set(rawOptions.map((m) => Math.round(m)))).sort((a, b) => a - b)
      : [...DEFAULT_DURATION_MONTH_OPTIONS];

  const weeksFallback =
    typeof course?.defaultDurationWeeks === 'number' && course.defaultDurationWeeks > 0
      ? Math.max(1, Math.round(course.defaultDurationWeeks / 4))
      : 3;

  const candidateDefault =
    typeof course?.defaultDurationMonths === 'number' && course.defaultDurationMonths >= 1
      ? Math.round(course.defaultDurationMonths)
      : availableDurationMonths.includes(weeksFallback)
      ? weeksFallback
      : availableDurationMonths[0] ?? 3;

  const recommendedSessionsPerWeek =
    typeof course?.recommendedSessionsPerWeek === 'number' &&
    course.recommendedSessionsPerWeek >= 1
      ? Math.round(course.recommendedSessionsPerWeek)
      : course?.division === 'technology'
      ? 2
      : 2;

  const expectedHoursPerWeek =
    typeof course?.expectedHoursPerWeek === 'number' && course.expectedHoursPerWeek >= 1
      ? Number(course.expectedHoursPerWeek)
      : recommendedSessionsPerWeek * 1.5;

  return {
    availableDurationMonths,
    defaultDurationMonths: candidateDefault,
    recommendedSessionsPerWeek,
    expectedHoursPerWeek,
  };
}

export const SEED_CATALOG_COURSES: Array<
  Omit<CatalogCourse, 'createdAt' | 'updatedAt'>
> = [
  ...TECH_COURSE_SEEDS.map((c, idx) => ({
    id: c.id,
    code: c.code,
    title: c.title,
    division: 'technology' as const,
    category: c.category,
    description: c.description,
    applicableLevels: c.levels ?? ['Beginner', 'Intermediate', 'Advanced'],
    applicableFrameworks: ['universal', ...ALL_FRAMEWORKS],
    defaultDurationWeeks: c.weeks ?? 12,
    availableDurationMonths: [3, 6, 9, 12],
    defaultDurationMonths:
      (c.weeks ?? 12) >= 16 ? 6 : (c.weeks ?? 12) <= 8 ? 3 : 3,
    recommendedSessionsPerWeek: 2,
    expectedHoursPerWeek: 3,
    legacySubject: Subject.TECHNOLOGY,
    isActive: true,
    isSystemCourse: true,
    visibility: 'catalog' as const,
    sortOrder: idx + 1,
    createdByUid: 'system',
  })),
  ...ACADEMIC_COURSE_SEEDS.map((c, idx) => ({
    id: c.id,
    code: c.code,
    title: c.title,
    division: 'academic' as const,
    category: c.category,
    description: c.description,
    applicableLevels: c.nerdcGrades,
    applicableFrameworks: c.frameworks,
    defaultDurationWeeks: 12,
    availableDurationMonths: [3, 6, 9, 12],
    defaultDurationMonths: 3,
    recommendedSessionsPerWeek: 2,
    expectedHoursPerWeek: 3,
    legacySubject: c.legacySubject,
    isActive: true,
    isSystemCourse: true,
    visibility: 'catalog' as const,
    sortOrder: 200 + idx + 1,
    createdByUid: 'system',
  })),
];

export function isCourseAvailableForEnrollment(
  course: CatalogCourse,
  gradeOrLevel: string,
  frameworkId: CurriculumFrameworkId
): { available: boolean; reason?: string } {
  if (!course.isActive) {
    return { available: false, reason: 'This course is currently inactive in the catalogue.' };
  }

  if (course.division === 'technology') {
    const levelMatch =
      course.applicableLevels.length === 0 ||
      course.applicableLevels.includes(gradeOrLevel) ||
      TECH_SKILL_LEVELS.includes(gradeOrLevel as TechSkillLevel);
    if (!levelMatch) {
      return {
        available: false,
        reason: `${course.title} is scoped to: ${course.applicableLevels.join(', ')}.`,
      };
    }
    return { available: true };
  }

  // Academic subject: evaluate framework + grade rules strictly
  const seedMatch = ACADEMIC_COURSE_SEEDS.find((s) => s.id === course.id);
  const frameworkAllowed =
    course.applicableFrameworks.includes('universal') ||
    course.applicableFrameworks.includes(frameworkId);

  if (!frameworkAllowed) {
    return {
      available: false,
      reason: `${course.title} is not part of the ${CURRICULUM_FRAMEWORKS[frameworkId].shortLabel} framework.`,
    };
  }

  if (seedMatch && course.isSystemCourse) {
    const allowedGrades =
      frameworkId === CurriculumFrameworkId.NG_NERDC
        ? seedMatch.nerdcGrades
        : seedMatch.internationalGrades;
    if (!allowedGrades.includes(gradeOrLevel as AcademicGradeLevel)) {
      return {
        available: false,
        reason: `${course.title} is not offered at ${getGradeDisplayLabel(
          gradeOrLevel,
          frameworkId
        )} under ${CURRICULUM_FRAMEWORKS[frameworkId].shortLabel}.`,
      };
    }
    return { available: true };
  }

  if (
    course.applicableLevels.length > 0 &&
    !course.applicableLevels.includes(gradeOrLevel)
  ) {
    return {
      available: false,
      reason: `${course.title} is configured for ${course.applicableLevels.join(', ')}.`,
    };
  }

  return { available: true };
}

function makeTopics(
  prefix: string,
  specs: Array<{
    moduleTitle: string;
    week: number;
    term: string;
    title: string;
    subtopics: string[];
    objectives: string;
    practical: string;
    project: string;
    classwork: string;
    homework: string;
    assessment: string;
    outcomes: string;
  }>
): { modules: CurriculumModuleSummary[]; topics: CurriculumTopic[] } {
  const modMap = new Map<string, CurriculumModuleSummary>();
  const topics: CurriculumTopic[] = specs.map((sp, i) => {
    const modKey = `${sp.term}::${sp.moduleTitle}`;
    if (!modMap.has(modKey)) {
      modMap.set(modKey, {
        moduleId: `${prefix}_mod_${modMap.size + 1}`,
        title: sp.moduleTitle,
        termLabel: sp.term,
        summary: `${sp.term} structured learning unit covering ${sp.moduleTitle.toLowerCase()}.`,
      });
    }
    return {
      topicId: `${prefix}_top_${i + 1}`,
      moduleTitle: sp.moduleTitle,
      weekNumber: sp.week,
      termLabel: sp.term,
      title: sp.title,
      subtopics: sp.subtopics,
      learningObjectives: sp.objectives,
      practicalActivities: sp.practical,
      projects: sp.project,
      classwork: sp.classwork,
      homework: sp.homework,
      assessmentTasks: sp.assessment,
      expectedOutcomes: sp.outcomes,
    };
  });

  return { modules: Array.from(modMap.values()), topics };
}

function buildMathAcademicTemplate(
  grade: AcademicGradeLevel,
  frameworkId: CurriculumFrameworkId,
  termOrDuration: string,
  learningObjectives: string,
  expectedOutcomes: string,
  topicSpecs: Parameters<typeof makeTopics>[1]
): Omit<CurriculumTemplate, 'createdAt' | 'updatedAt'> {
  const id = `tpl_${slugifyCourseId('mth', `${grade}_${frameworkId}`)}`;
  const { modules, topics } = makeTopics(id, topicSpecs);
  return {
    id,
    courseId: 'acad_mathematics',
    courseTitle: 'Mathematics',
    division: 'academic',
    category: 'Core Sciences & Mathematics',
    gradeOrLevel: grade,
    frameworkId,
    termOrDuration,
    learningObjectives,
    expectedOutcomes,
    modules,
    topics,
    status: 'active',
    version: 1,
    visibility: 'catalog',
    createdByUid: 'system',
  };
}

function buildCourseTemplate(params: {
  id: string;
  courseId: string;
  courseTitle: string;
  division: 'technology' | 'academic';
  category: string;
  gradeOrLevel: string;
  frameworkId: CurriculumFrameworkId | 'universal';
  termOrDuration: string;
  learningObjectives: string;
  expectedOutcomes: string;
  specs: Parameters<typeof makeTopics>[1];
}): Omit<CurriculumTemplate, 'createdAt' | 'updatedAt'> {
  const { modules, topics } = makeTopics(params.id, params.specs);
  return {
    id: params.id,
    courseId: params.courseId,
    courseTitle: params.courseTitle,
    division: params.division,
    category: params.category,
    gradeOrLevel: params.gradeOrLevel,
    frameworkId: params.frameworkId,
    termOrDuration: params.termOrDuration,
    learningObjectives: params.learningObjectives,
    expectedOutcomes: params.expectedOutcomes,
    modules,
    topics,
    status: 'active',
    version: 1,
    visibility: 'catalog',
    createdByUid: 'system',
  };
}

export const SEED_CURRICULUM_TEMPLATES: Array<
  Omit<CurriculumTemplate, 'createdAt' | 'updatedAt'>
> = [
  // MATHEMATICS — NERDC Primary 1, 3, 5, JSS 1, 2, 3, SS 1, 2, 3
  buildMathAcademicTemplate(
    'Primary 1',
    CurriculumFrameworkId.NG_NERDC,
    '3 Terms (12 Core Weeks)',
    'Build whole-number fluency up to 100, place value foundations, basic addition/subtraction, and everyday shapes and measurement.',
    'Students count accurately, add and subtract within 50, identify 2D shapes, and compare lengths and coins.',
    [
      {
        moduleTitle: 'Number Foundations & Place Value',
        week: 1,
        term: 'Term 1',
        title: 'Counting and Ordering Whole Numbers 1–50',
        subtopics: ['Counting objects 1–50', 'Reading & writing numerals', 'Ordering numbers'],
        objectives: 'Count reliably up to 50 and arrange numbers in ascending order.',
        practical: 'Use counters and number line mats to group tens and ones.',
        project: 'Create an illustrated 1–50 classroom number chart.',
        classwork: 'Complete missing numbers in sequences up to 50.',
        homework: 'Practice counting household objects and writing totals.',
        assessment: 'Oral counting check & 10-item sequencing quiz.',
        outcomes: 'Learner reads and writes numerals 1–50 without reversals.',
      },
      {
        moduleTitle: 'Number Foundations & Place Value',
        week: 2,
        term: 'Term 1',
        title: 'Tens and Units Place Value',
        subtopics: ['Grouping in tens', 'Identifying tens digit vs units digit', 'Abacus representation'],
        objectives: 'Break 2-digit numbers into tens and units.',
        practical: 'Bundle craft sticks in groups of 10 with rubber bands.',
        project: 'Abacus number card matching game.',
        classwork: 'Draw tens and ones blocks for 8 given numbers.',
        homework: 'Write 6 two-digit numbers as tens + units.',
        assessment: 'Place-value worksheet (10 marks).',
        outcomes: 'Learner explains why 24 equals 2 tens and 4 units.',
      },
      {
        moduleTitle: 'Basic Operations',
        week: 3,
        term: 'Term 2',
        title: 'Addition and Subtraction Within 20',
        subtopics: ['Number bonds to 10 & 20', 'Counting on and back', 'Word story problems'],
        objectives: 'Solve single- and double-digit addition and subtraction problems accurately.',
        practical: 'Role-play mini market transactions using play tokens.',
        project: 'Illustrated addition story booklet (3 short stories).',
        classwork: '12 fluency sums and 3 picture word problems.',
        homework: 'Family number-bond flashcards practice.',
        assessment: 'Timed 10-question mental arithmetic check.',
        outcomes: 'Learner recalls number bonds to 10 and solves word problems.',
      },
      {
        moduleTitle: 'Geometry & Everyday Measurement',
        week: 4,
        term: 'Term 3',
        title: '2D Shapes, Length Comparison, and Nigerian Coins',
        subtopics: ['Circle, square, triangle, rectangle', 'Longer vs shorter', 'Recognizing Naira notes/coins'],
        objectives: 'Identify common 2D shapes and compare object lengths visually and with non-standard units.',
        practical: 'Sort shape cutouts and measure desk width using pencils.',
        project: 'Shape robot collage labeling each shape used.',
        classwork: 'Match shapes to real classroom objects.',
        homework: 'Draw 4 items from home shaped like circles or rectangles.',
        assessment: 'Practical shape & measurement check.',
        outcomes: 'Learner names four 2D shapes and compares two lengths accurately.',
      },
    ]
  ),

  buildMathAcademicTemplate(
    'Primary 5',
    CurriculumFrameworkId.NG_NERDC,
    '3 Terms (12 Core Weeks)',
    'Master multi-digit operations, fractions/decimals/percentages, perimeter/area/volume, and introductory algebraic thinking.',
    'Students convert between fractions, decimals, and percentages fluently, compute area/volume, and interpret data charts.',
    [
      {
        moduleTitle: 'Numbers, Factors & Multiples',
        week: 1,
        term: 'Term 1',
        title: 'Place Value to Millions, Roman Numerals & Rounding',
        subtopics: ['7-digit place value', 'Roman numerals I–M', 'Rounding to nearest 100 and 1,000'],
        objectives: 'Read, write, compare, and round whole numbers up to 1,000,000.',
        practical: 'Place-value slider manipulation and Roman numeral puzzle cards.',
        project: 'City population comparison table rounded to nearest 1,000.',
        classwork: '10 expanded notation and Roman numeral conversions.',
        homework: 'Convert 12 historical years into Roman numerals.',
        assessment: 'Unit diagnostic check (15 marks).',
        outcomes: 'Student accurately reads large numbers and writes Roman numerals.',
      },
      {
        moduleTitle: 'Numbers, Factors & Multiples',
        week: 2,
        term: 'Term 1',
        title: 'Prime Numbers, HCF, and LCM',
        subtopics: ['Prime factorization trees', 'Highest Common Factor (HCF)', 'Lowest Common Multiple (LCM)'],
        objectives: 'Compute HCF and LCM for pairs/triplets of numbers using prime factorization.',
        practical: 'Sieve of Eratosthenes grid shading from 1 to 100.',
        project: 'Bus timetable synchronization problem using LCM.',
        classwork: 'Find HCF and LCM of 6 number pairs.',
        homework: '4 real-world LCM & HCF word problems.',
        assessment: 'Short problem-solving quiz.',
        outcomes: 'Student applies factor trees to find HCF and LCM reliably.',
      },
      {
        moduleTitle: 'Fractions, Decimals & Percentages',
        week: 3,
        term: 'Term 1',
        title: 'Operations with Unlike Fractions and Mixed Numbers',
        subtopics: ['Equivalent fractions', 'Adding/subtracting unlike denominators', 'Multiplying & dividing fractions'],
        objectives: 'Add, subtract, and simplify mixed numbers using LCM.',
        practical: 'Fraction strip visual comparison lab.',
        project: 'Recipe scaling sheet converting portions for a class party.',
        classwork: '8 mixed fraction operations.',
        homework: '6 fraction word problems with step-by-step working.',
        assessment: 'Fractions mastery check.',
        outcomes: 'Student converts unlike fractions to common denominators accurately.',
      },
      {
        moduleTitle: 'Fractions, Decimals & Percentages',
        week: 4,
        term: 'Term 2',
        title: 'Decimals, Percentages & Simple Profit/Loss',
        subtopics: ['Fraction-decimal-percentage equivalence', 'Percentage of quantities', 'Discount and profit'],
        objectives: 'Convert cleanly among fractions, decimals, and percentages and solve commercial percentage tasks.',
        practical: 'Simulated store discount pricing exercise.',
        project: 'Mock shop budget calculating 10% and 25% discounts.',
        classwork: 'Equivalence conversion table + 5 discount problems.',
        homework: 'Calculate percentage scores across 5 mock tests.',
        assessment: 'Commercial arithmetic mini-test.',
        outcomes: 'Student fluently expresses values across all three forms.',
      },
      {
        moduleTitle: 'Measurement, Geometry & Data',
        week: 5,
        term: 'Term 2',
        title: 'Perimeter, Area of Compound Shapes & Volume of Cuboids',
        subtopics: ['Perimeter formulas', 'Decomposing L-shapes', 'Volume = L × W × H'],
        objectives: 'Calculate area of composite rectangles/triangles and volume of rectangular prisms.',
        practical: 'Grid paper layout decomposition and unit-cube box packing.',
        project: 'Floor plan measurement and tile area estimation.',
        classwork: '4 compound-area and 4 cuboid-volume problems.',
        homework: 'Measure a real carton at home and compute its volume.',
        assessment: 'Geometry practical assessment.',
        outcomes: 'Student distinguishes perimeter, area, and cubic volume units.',
      },
      {
        moduleTitle: 'Measurement, Geometry & Data',
        week: 6,
        term: 'Term 3',
        title: 'Angles, Lines, Simple Equations & Bar/Pie Data Handling',
        subtopics: ['Measuring angles with protractor', 'Open sentences & balancing equations', 'Mean, median, mode & bar charts'],
        objectives: 'Measure and classify angles, solve 1-step linear sentences, and compute averages.',
        practical: 'Protractor angle hunt and class survey graphing.',
        project: 'Mini survey dashboard (mode, mean, and hand-drawn bar chart).',
        classwork: 'Construct 4 angles and solve 6 simple equations.',
        homework: 'Calculate mean/median/mode for a 10-day weather dataset.',
        assessment: 'End-of-year comprehensive review paper.',
        outcomes: 'Student measures angles within ±2° and interprets summary statistics.',
      },
    ]
  ),

  buildMathAcademicTemplate(
    'JSS 1',
    CurriculumFrameworkId.NG_NERDC,
    '3 Terms (12 Core Weeks)',
    'Transition from primary arithmetic to directed numbers, algebraic simplification, plane geometry, and basic statistics.',
    'Students operate confidently with integers, simplify linear expressions, construct angles, and solve 1-variable equations.',
    [
      {
        moduleTitle: 'Number Systems & Directed Numbers',
        week: 1,
        term: 'Term 1',
        title: 'Binary Numbers, Place Value & Directed Integers',
        subtopics: ['Base 10 & Base 2 conversions', 'Number line operations with negatives', 'BODMAS/PEMDAS order'],
        objectives: 'Convert between decimal and binary and evaluate integer expressions using order of operations.',
        practical: 'Flip-card binary counter demonstration.',
        project: 'Temperature and elevation gain/loss integer tracker.',
        classwork: '10 integer & binary conversion exercises.',
        homework: 'Solve 8 multi-step BODMAS problems.',
        assessment: 'Topic diagnostic quiz.',
        outcomes: 'Learner evaluates negative number operations without sign errors.',
      },
      {
        moduleTitle: 'Algebraic Foundations',
        week: 2,
        term: 'Term 2',
        title: 'Algebraic Simplification, Substitution & Linear Equations',
        subtopics: ['Collecting like terms', 'Expanding single brackets', 'Balancing equations with unknowns on one side'],
        objectives: 'Simplify algebraic expressions and solve linear equations in one variable.',
        practical: 'Algebra tile balancing activity.',
        project: 'Translating 5 real word scenarios into equations and solving them.',
        classwork: '12 simplification and equation exercises.',
        homework: 'Solve 8 linear equations with verification checks.',
        assessment: 'Algebra proficiency checkpoint.',
        outcomes: 'Learner isolates unknowns and verifies solutions by substitution.',
      },
      {
        moduleTitle: 'Geometry & Mensuration',
        week: 3,
        term: 'Term 2',
        title: 'Properties of Angles, Triangles & Plane Figures',
        subtopics: ['Angles on straight line & at a point', 'Parallel lines (alternate/corresponding)', 'Circumference & area of circles'],
        objectives: 'Deduce unknown angles using geometric theorems and calculate circle measurements.',
        practical: 'Compass-and-straightedge angle bisection lab.',
        project: 'Geometric bridge truss sketch labeling all angle relationships.',
        classwork: '8 angle-chasing diagrams.',
        homework: '6 circle circumference & area problems (π = 22/7).',
        assessment: 'Geometry reasoning paper.',
        outcomes: 'Learner justifies each step in angle calculations with theorem names.',
      },
      {
        moduleTitle: 'Statistics & Data Interpretation',
        week: 4,
        term: 'Term 3',
        title: 'Frequency Tables, Pictograms, Pie Charts & Averages',
        subtopics: ['Tally and frequency tables', 'Calculating pie chart sectors (360°)', 'Mean, median, mode & range'],
        objectives: 'Organize raw data into frequency distributions and construct accurate pie charts.',
        practical: 'Protractor pie-chart drawing workshop.',
        project: 'Student study-time distribution report with pie chart and averages.',
        classwork: 'Build frequency table and pie chart from 30-item dataset.',
        homework: 'Interpret two real-world statistical charts.',
        assessment: 'End-of-term cumulative JSS 1 exam review.',
        outcomes: 'Learner computes sector angles accurately and compares averages.',
      },
    ]
  ),

  buildMathAcademicTemplate(
    'JSS 2',
    CurriculumFrameworkId.NG_NERDC,
    '3 Terms (12 Core Weeks)',
    'Deepen proportional reasoning, standard form, simultaneous linear equations, Pythagoras theorem, and basic probability.',
    'Students compute compound ratios, apply Pythagoras theorem, plot linear graphs, and calculate experimental/theoretical probabilities.',
    [
      {
        moduleTitle: 'Number & Proportion',
        week: 1,
        term: 'Term 1',
        title: 'Standard Form, Laws of Indices & Commercial Arithmetic',
        subtopics: ['Writing large/small numbers in A × 10^n', 'Index laws for multiplication/division', 'Simple & compound interest'],
        objectives: 'Convert numbers into standard form and solve multi-year simple and compound interest problems.',
        practical: 'Compare astronomical distances in standard form.',
        project: 'Savings account vs simple-interest investment comparison sheet.',
        classwork: '10 standard form & index problems.',
        homework: '5 banking & hire-purchase calculations.',
        assessment: 'Number & commercial math quiz.',
        outcomes: 'Student accurately simplifies positive/zero/negative integer indices.',
      },
      {
        moduleTitle: 'Algebra & Linear Graphs',
        week: 2,
        term: 'Term 2',
        title: 'Expansion, Factorization & Cartesian Linear Graphs',
        subtopics: ['Expanding binomials', 'Common-factor factorization', 'Plotting y = mx + c on Cartesian plane'],
        objectives: 'Plot straight-line graphs from tables of values and find graphical intersections.',
        practical: 'Graph-paper linear plotting & gradient measurement.',
        project: 'Taxi fare linear model plotting cost vs distance.',
        classwork: 'Factorize 8 expressions and plot 2 linear lines.',
        homework: 'Graph 3 lines and identify y-intercepts and gradients.',
        assessment: 'Algebraic graphing evaluation.',
        outcomes: 'Student reads coordinates, gradient, and intercepts accurately.',
      },
      {
        moduleTitle: 'Geometry & Probability',
        week: 3,
        term: 'Term 3',
        title: 'Pythagoras Theorem, Bearings & Introductory Probability',
        subtopics: ['a² + b² = c² applications', 'Angles of elevation/depression', 'Sample space and simple probability'],
        objectives: 'Solve right-angled triangle sides and determine event probabilities between 0 and 1.',
        practical: 'Clinometer height estimation & coin/dice experiment trials.',
        project: 'Right-triangle ladder safety & probability experiment report.',
        classwork: '6 Pythagoras problems + 6 sample-space exercises.',
        homework: 'Compare theoretical vs 50-trial dice probabilities.',
        assessment: 'JSS 2 readiness assessment.',
        outcomes: 'Student identifies hypotenuse reliably and expresses probability as fraction/decimal.',
      },
    ]
  ),

  buildMathAcademicTemplate(
    'SS 1',
    CurriculumFrameworkId.NG_NERDC,
    '3 Terms (12 Core Weeks)',
    'Establish Senior Secondary foundations in number bases, indices/logarithms, sets, quadratic equations, trigonometry, and mensuration.',
    'Students solve quadratic equations by multiple methods, use logarithm tables/indices, analyze Venn diagrams, and prove circle/triangle theorems.',
    [
      {
        moduleTitle: 'Indices, Logarithms & Set Theory',
        week: 1,
        term: 'Term 1',
        title: 'Number Bases, Modular Arithmetic & Laws of Indices/Logarithms',
        subtopics: ['Arithmetic in Bases 2, 5, 8', 'Modular addition/multiplication', 'Logarithm computation & laws'],
        objectives: 'Solve equations involving fractional indices and simplify base-10 logarithmic expressions.',
        practical: 'Modulo clock arithmetic patterns and log-law proof exercises.',
        project: 'Number-base encryption cipher puzzle.',
        classwork: '10 index & logarithm simplifications.',
        homework: '8 modular arithmetic & base conversion problems.',
        assessment: 'SS 1 foundational check.',
        outcomes: 'Student transitions fluently between exponential and logarithmic forms.',
      },
      {
        moduleTitle: 'Sets & Algebraic Quadratics',
        week: 2,
        term: 'Term 2',
        title: 'Venn Diagrams & Quadratic Equations',
        subtopics: ['2- and 3-set Venn problems', 'Factorization & completing the square', 'Quadratic formula & graphs'],
        objectives: 'Model real-world set overlaps and solve quadratic equations algebraically and graphically.',
        practical: 'Graphing parabolas and locating roots & vertex.',
        project: 'Projectile height curve modeled with a quadratic equation.',
        classwork: '3 three-set Venn diagrams + 6 quadratic equations.',
        homework: 'Plot y = x² - 3x - 4 and read roots.',
        assessment: 'Algebraic problem test.',
        outcomes: 'Student determines discriminant, roots, and turning points.',
      },
      {
        moduleTitle: 'Trigonometry & Circle Geometry',
        week: 3,
        term: 'Term 3',
        title: 'Trigonometric Ratios (SOHCAHTOA), Bearings & Mensuration',
        subtopics: ['Sine, cosine, tangent for 0°–360°', 'Arc length, sector & segment area', '3D surface area & volume'],
        objectives: 'Solve navigation bearing problems and compute areas/volumes of cones, pyramids, and sectors.',
        practical: 'Scale bearing drawing + sector-to-cone paper folding.',
        project: 'Surveyor bearing map between three landmarks.',
        classwork: '6 trigonometry & 4 solid-mensuration problems.',
        homework: 'Calculate total surface area and volume of 3 composite solids.',
        assessment: 'SS 1 cumulative mock exam.',
        outcomes: 'Student applies SOHCAHTOA and mensuration formulas with precision.',
      },
    ]
  ),

  // Additional Academic Templates (English, Basic Science, Basic Tech, Physics, Biology, Computer Studies)
  buildCourseTemplate({
    id: 'tpl_acad_english_primary_5_ng_nerdc',
    courseId: 'acad_english',
    courseTitle: 'English Language',
    division: 'academic',
    category: 'Languages & Communication',
    gradeOrLevel: 'Primary 5',
    frameworkId: CurriculumFrameworkId.NG_NERDC,
    termOrDuration: '3 Terms (12 Core Weeks)',
    learningObjectives: 'Strengthen reading inference, parts of speech mastery, formal/informal composition, and oral presentation fluency.',
    expectedOutcomes: 'Learner writes coherent 3-paragraph essays, identifies clauses/tenses, and answers inferential reading questions accurately.',
    specs: [
      {
        moduleTitle: 'Comprehension & Grammar Accuracy',
        week: 1,
        term: 'Term 1',
        title: 'Reading Inference, Word Classes & Concord Rules',
        subtopics: ['Main idea vs supporting details', 'Subject-verb agreement', 'Context clues for vocabulary'],
        objectives: 'Extract explicit and implied meaning from passages and apply subject-verb concord rules.',
        practical: 'Guided passage annotation and peer reading circle.',
        project: 'Personal vocabulary journal with 20 contextual sentences.',
        classwork: 'Comprehension passage + 10 concord corrections.',
        homework: 'Read short biography and summarize in 5 sentences.',
        assessment: 'Comprehension and grammar quiz.',
        outcomes: 'Learner justifies answers using textual evidence.',
      },
      {
        moduleTitle: 'Structured Writing & Tenses',
        week: 2,
        term: 'Term 2',
        title: 'Narrative & Informal Letter Composition',
        subtopics: ['Paragraph topic sentences', 'Past/perfect tenses', 'Punctuation & dialogue mechanics'],
        objectives: 'Plan and draft well-structured narrative essays and informal letters.',
        practical: 'Mind-map outline workshop before drafting.',
        project: 'Write a 200-word letter describing a science excursion.',
        classwork: 'Paragraph editing and tense consistency drill.',
        homework: 'Final polished narrative essay draft.',
        assessment: 'Writing rubric evaluation (structure, grammar, vocabulary).',
        outcomes: 'Learner organizes ideas clearly with minimal punctuation errors.',
      },
      {
        moduleTitle: 'Oral Fluency & Persuasive Writing',
        week: 3,
        term: 'Term 3',
        title: 'Formal Letters, Debates & Active/Passive Voice',
        subtopics: ['Formal letter salutations & tone', 'Active vs passive transformations', '2-minute structured speech'],
        objectives: 'Distinguish formal/informal registers and transform sentences between active and passive voice.',
        practical: 'Mini classroom debate with structured rebuttals.',
        project: 'Formal request letter to a school principal.',
        classwork: '8 voice transformation exercises.',
        homework: 'Prepare 3 speaking cue cards for oral presentation.',
        assessment: 'Oral fluency check + formal writing task.',
        outcomes: 'Learner speaks audibly with clear organization and formal tone.',
      },
    ],
  }),

  buildCourseTemplate({
    id: 'tpl_acad_basic_science_primary_5_ng_nerdc',
    courseId: 'acad_basic_science',
    courseTitle: 'Basic Science',
    division: 'academic',
    category: 'Core Sciences & Mathematics',
    gradeOrLevel: 'Primary 5',
    frameworkId: CurriculumFrameworkId.NG_NERDC,
    termOrDuration: '3 Terms (12 Core Weeks)',
    learningObjectives: 'Develop observation and experimental skills across environmental changes, human body systems, matter, and simple energy.',
    expectedOutcomes: 'Students explain erosion/pollution mitigation, label skeletal/circulatory diagrams, and investigate states of matter safely.',
    specs: [
      {
        moduleTitle: 'Living Things & Environment',
        week: 1,
        term: 'Term 1',
        title: 'Environmental Changes, Erosion & Pollution Control',
        subtopics: ['Agents of soil erosion', 'Air/water pollution sources', 'Conservation methods'],
        objectives: 'Identify causes of erosion and design practical conservation actions.',
        practical: 'Tray soil-erosion simulation comparing bare soil vs grass cover.',
        project: 'Local environmental stewardship poster.',
        classwork: 'Match pollutants to prevention steps.',
        homework: 'Observe and log 3 waste-recycling practices at home.',
        assessment: 'Short explanation quiz.',
        outcomes: 'Learner connects vegetation cover to reduced topsoil loss.',
      },
      {
        moduleTitle: 'Human Body Systems',
        week: 2,
        term: 'Term 2',
        title: 'Skeletal, Muscular & Circulatory Foundations',
        subtopics: ['Major bones & joints', 'Heart, blood vessels & pulse', 'Healthy habits'],
        objectives: 'Explain how muscles, bones, and circulation work together during exercise.',
        practical: 'Measure resting vs post-jumping pulse rates.',
        project: 'Labeled anatomical paper craft of joint types.',
        classwork: 'Diagram labeling + pulse data table.',
        homework: 'Record pulse rates for two family members before/after walking.',
        assessment: 'Human biology check.',
        outcomes: 'Learner explains why heart rate rises with physical exertion.',
      },
      {
        moduleTitle: 'Matter, Mixtures & Energy',
        week: 3,
        term: 'Term 3',
        title: 'States of Matter, Heat Transfer & Simple Circuits',
        subtopics: ['Evaporation vs condensation', 'Conductors vs insulators', 'Bulb-battery-switch circuit'],
        objectives: 'Test conductive materials and assemble safe series circuits.',
        practical: 'Circuit tester lab for classroom materials (wood, foil, coin, plastic).',
        project: 'Solar oven or insulated cup heat-retention test.',
        classwork: 'Classify 10 items as conductors or insulators.',
        homework: 'Draw a circuit diagram with switch open vs closed.',
        assessment: 'Practical science demonstration.',
        outcomes: 'Learner builds a working circuit and predicts conductor behavior.',
      },
    ],
  }),

  buildCourseTemplate({
    id: 'tpl_acad_physics_ss1_ng_nerdc',
    courseId: 'acad_physics',
    courseTitle: 'Physics',
    division: 'academic',
    category: 'Core Sciences & Mathematics',
    gradeOrLevel: 'SS 1',
    frameworkId: CurriculumFrameworkId.NG_NERDC,
    termOrDuration: '3 Terms (12 Core Weeks)',
    learningObjectives: 'Establish quantitative mastery of SI units, kinematics, Newtons laws, work/energy, thermal expansion, and electrostatics.',
    expectedOutcomes: 'Students resolve vectors, plot motion graphs, solve mechanics equations, and record experimental uncertainties accurately.',
    specs: [
      {
        moduleTitle: 'Measurement & Kinematics',
        week: 1,
        term: 'Term 1',
        title: 'Fundamental vs Derived Units, Vernier Calipers & Linear Motion',
        subtopics: ['SI units & dimensions', 'Distance-time & velocity-time graphs', 'Equations of uniform acceleration'],
        objectives: 'Interpret gradients and areas under motion graphs and apply v = u + at.',
        practical: 'Timing trolley/ball descent and plotting v–t graphs.',
        project: 'Motion sensor / stopwatch acceleration experiment writeup.',
        classwork: '8 dimensional analysis & kinematics calculations.',
        homework: 'Solve 6 v-t graph area & deceleration tasks.',
        assessment: 'Quantitative kinematics test.',
        outcomes: 'Student computes acceleration from slope and distance from area accurately.',
      },
      {
        moduleTitle: 'Dynamics, Work & Energy',
        week: 2,
        term: 'Term 2',
        title: 'Newton’s Laws, Friction, Momentum & Conservation of Energy',
        subtopics: ['F = ma free-body diagrams', 'Kinetic & potential energy', 'Power & efficiency of machines'],
        objectives: 'Analyze forces on inclined/horizontal surfaces and calculate mechanical efficiency.',
        practical: 'Spring-balance pulley friction & efficiency measurement.',
        project: 'Simple machine mechanical advantage lab report.',
        classwork: '6 force-diagram & energy conservation problems.',
        homework: '5 efficiency and power problems.',
        assessment: 'Dynamics problem paper.',
        outcomes: 'Student applies conservation of mechanical energy cleanly.',
      },
      {
        moduleTitle: 'Heat & Electricity Foundations',
        week: 3,
        term: 'Term 3',
        title: 'Thermal Expansion, Specific Heat Capacity & Electric Circuits',
        subtopics: ['Linear expansivity', 'Q = mcΔθ calorimetry', 'Ohm’s Law V = IR & resistors'],
        objectives: 'Calculate thermal energy transfers and analyze series/parallel resistor networks.',
        practical: 'Ohmic conductor V–I plotting lab.',
        project: 'Household appliance wattage and daily energy cost audit.',
        classwork: '6 calorimetry & circuit resistance calculations.',
        homework: 'Determine equivalent resistance in 4 mixed circuits.',
        assessment: 'SS 1 Physics cumulative exam review.',
        outcomes: 'Student connects laboratory V-I slopes directly to electrical resistance.',
      },
    ],
  }),

  // TECHNOLOGY & DIGITAL SKILLS TEMPLATES
  buildCourseTemplate({
    id: 'tpl_tech_scratch_beginner',
    courseId: 'tech_prog_scratch',
    courseTitle: 'Scratch Programming',
    division: 'technology',
    category: TechCategory.PROGRAMMING_SOFTWARE,
    gradeOrLevel: 'Beginner',
    frameworkId: 'universal',
    termOrDuration: '10-Week Guided Studio',
    learningObjectives: 'Introduce algorithmic thinking, coordinate motion, loops, conditionals, variables, and game design in Scratch.',
    expectedOutcomes: 'Learner builds three complete interactive Scratch projects including a multi-level scored game.',
    specs: [
      {
        moduleTitle: 'Stage, Sprites & Motion Logic',
        week: 1,
        term: 'Phase 1',
        title: 'Scratch Workspace, X/Y Coordinates & Event Triggers',
        subtopics: ['Sprites vs Backdrops', 'Green flag & key-press events', 'Glide vs Move steps on X/Y grid'],
        objectives: 'Navigate the Scratch editor and animate a sprite across exact X/Y coordinates.',
        practical: 'Interactive animated greeting card with sound effects.',
        project: 'Guided Tour Story across 3 backdrop scenes.',
        classwork: 'Position 3 sprites at specific quadrant coordinates.',
        homework: 'Add custom dialogue bubbles and costume changes.',
        assessment: 'Project rubric checking event triggers and coordinate accuracy.',
        outcomes: 'Student controls sprite movement cleanly using X/Y coordinates.',
      },
      {
        moduleTitle: 'Loops, Conditionals & Sensing',
        week: 2,
        term: 'Phase 2',
        title: 'Forever Loops, Repeat Blocks & Collision Sensing',
        subtopics: ['Repeat vs Forever loops', 'If-Then sensing blocks', 'Sound and color collision'],
        objectives: 'Implement keyboard arrow movement and boundary/obstacle collision detection.',
        practical: 'Maze runner prototype preventing wall pass-through.',
        project: '2-level Maze Adventure with finish portal.',
        classwork: 'Debug broken maze collision script.',
        homework: 'Add a patrolling hazard sprite to Level 2.',
        assessment: 'Playtest & code walk-through.',
        outcomes: 'Student explains when to use Forever + If-Then blocks.',
      },
      {
        moduleTitle: 'Variables, Cloning & Game Capstone',
        week: 3,
        term: 'Phase 3',
        title: 'Score/Lives Variables, Broadcasting & Final Arcade Game',
        subtopics: ['Score & Timer variables', 'Broadcast messages for level switches', 'Clones for collectibles'],
        objectives: 'Design, build, and present an original arcade game with scoring and win/lose states.',
        practical: 'Catch-the-Stars score & timer studio.',
        project: 'Capstone Original Arcade Game showcase.',
        classwork: 'Peer playtesting and bug-fix checklist.',
        homework: 'Polish game instructions screen and audio cues.',
        assessment: 'Capstone demo evaluation.',
        outcomes: 'Student independently builds a complete playable Scratch game.',
      },
    ],
  }),

  buildCourseTemplate({
    id: 'tpl_tech_python_beginner',
    courseId: 'tech_prog_python',
    courseTitle: 'Python Programming',
    division: 'technology',
    category: TechCategory.PROGRAMMING_SOFTWARE,
    gradeOrLevel: 'Beginner',
    frameworkId: 'universal',
    termOrDuration: '12-Week Core Track',
    learningObjectives: 'Master Python syntax, variables, conditionals, loops, functions, lists/dictionaries, and structured debugging.',
    expectedOutcomes: 'Learner writes clean modular Python scripts, reads user/file input, and delivers an interactive CLI capstone app.',
    specs: [
      {
        moduleTitle: 'Python Foundations',
        week: 1,
        term: 'Weeks 1–3',
        title: 'Variables, Data Types, Input/Output & String Formatting',
        subtopics: ['int, float, str, bool', 'f-strings & string slicing', 'Type casting & input validation'],
        objectives: 'Store, transform, and print formatted data cleanly in Python scripts.',
        practical: 'Build a Mad-Libs generator and unit converter CLI.',
        project: 'Personalized Student Bio & Grade Average Calculator.',
        classwork: 'Fix 6 type-mismatch syntax errors.',
        homework: 'Build a Naira-to-USD/GBP budget converter.',
        assessment: 'Live coding checkpoint (variables & f-strings).',
        outcomes: 'Student differentiates string concatenation from numeric arithmetic.',
      },
      {
        moduleTitle: 'Control Flow & Loops',
        week: 2,
        term: 'Weeks 4–6',
        title: 'Conditionals, While/For Loops & Algorithmic Problem Solving',
        subtopics: ['if/elif/else branching', 'for range() iteration', 'while loops & break/continue'],
        objectives: 'Construct decision trees and repetitive loops cleanly without infinite loop traps.',
        practical: 'Number guessing game with hints and attempt counter.',
        project: 'Interactive Math Times-Table Quiz Coach.',
        classwork: 'Trace loop output tables for 5 snippets.',
        homework: 'FizzBuzz + prime-number detector script.',
        assessment: 'Branching & loop debugging exercise.',
        outcomes: 'Student traces loop states and applies guards reliably.',
      },
      {
        moduleTitle: 'Functions & Collections',
        week: 3,
        term: 'Weeks 7–9',
        title: 'Reusable Functions, Lists, Tuples & Dictionaries',
        subtopics: ['def parameters & return values', 'List methods & comprehensions', 'Dictionaries for structured records'],
        objectives: 'Decompose programs into clean functions operating on lists and dictionaries.',
        practical: 'Classroom contact book & inventory search CLI.',
        project: 'Quiz Bank Engine storing questions/scores in dictionaries.',
        classwork: 'Refactor repetitive script into 4 pure functions.',
        homework: 'Word-frequency counter from a paragraph.',
        assessment: 'Data structures coding assessment.',
        outcomes: 'Student selects lists vs dictionaries appropriately and avoids global clutter.',
      },
      {
        moduleTitle: 'Files, Errors & Capstone',
        week: 4,
        term: 'Weeks 10–12',
        title: 'File Handling (JSON/CSV), Try/Except & Capstone Build',
        subtopics: ['try/except error safety', 'Reading/writing JSON files', 'Testing edge cases'],
        objectives: 'Persist application data safely to disk and handle invalid inputs gracefully.',
        practical: 'Expense tracker saving records to JSON.',
        project: 'Capstone Python Utility App (Expense / Study Planner CLI).',
        classwork: 'Write 5 exception-handling wrappers.',
        homework: 'Write README usage guide and test edge inputs.',
        assessment: 'Capstone code review & oral explanation.',
        outcomes: 'Student builds a resilient multi-module Python application.',
      },
    ],
  }),

  buildCourseTemplate({
    id: 'tpl_tech_python_intermediate',
    courseId: 'tech_prog_python',
    courseTitle: 'Python Programming',
    division: 'technology',
    category: TechCategory.PROGRAMMING_SOFTWARE,
    gradeOrLevel: 'Intermediate',
    frameworkId: 'universal',
    termOrDuration: '12-Week Applied Track',
    learningObjectives: 'Transition to Object-Oriented Python, API integration, virtual environments, automated unit testing, and data processing.',
    expectedOutcomes: 'Learner builds class-based Python packages tested with pytest and connected to external JSON REST APIs.',
    specs: [
      {
        moduleTitle: 'Object-Oriented Design',
        week: 1,
        term: 'Weeks 1–4',
        title: 'Classes, Encapsulation, Inheritance & Dataclasses',
        subtopics: ['__init__, methods, dunder methods', '@dataclass modeling', 'Composition vs inheritance'],
        objectives: 'Model real-world entities cleanly using Python classes and dataclasses.',
        practical: 'Library lending system with Member, Book, and Loan classes.',
        project: 'School Gradebook OOP Model with GPA calculation.',
        classwork: 'Refactor dictionary state into validated classes.',
        homework: 'Implement BankAccount subclass hierarchy with overdraft rules.',
        assessment: 'OOP architecture review.',
        outcomes: 'Learner enforces class invariants without brittle dicts.',
      },
      {
        moduleTitle: 'APIs, Packages & Testing',
        week: 2,
        term: 'Weeks 5–8',
        title: 'Virtual Environments, HTTP APIs & Pytest Suites',
        subtopics: ['venv & pip requirements', 'Fetching/parsing JSON APIs', 'Unit tests & mocking with pytest'],
        objectives: 'Consume external APIs safely and verify core logic with automated unit tests.',
        practical: 'Live weather / currency API client with fallback handling.',
        project: 'Tested CLI API Aggregator with 80%+ test coverage.',
        classwork: 'Write 8 pytest unit tests covering boundary cases.',
        homework: 'Add timeout & retry handling to API fetcher.',
        assessment: 'Automated test suite grading.',
        outcomes: 'Learner separates I/O from testable pure business logic.',
      },
      {
        moduleTitle: 'Automation & Capstone',
        week: 3,
        term: 'Weeks 9–12',
        title: 'SQLite Persistence, Async Tasks & Capstone Application',
        subtopics: ['Parameterized sqlite3 queries', 'Logging & CLI flags (argparse)', 'Packaging cleanly'],
        objectives: 'Combine SQLite persistence, OOP, and CLI interfaces into a maintainable tool.',
        practical: 'Task manager backed by parameterized SQLite.',
        project: 'Capstone Python Package with SQLite + Pytest + API sync.',
        classwork: 'Eliminate SQL injection vulnerability in sample snippet.',
        homework: 'Finalize documentation and live demo.',
        assessment: 'Capstone defense & code quality audit.',
        outcomes: 'Learner ships production-structured Python software.',
      },
    ],
  }),

  buildCourseTemplate({
    id: 'tpl_tech_frontend_beginner',
    courseId: 'tech_prog_frontend',
    courseTitle: 'Frontend Web Development',
    division: 'technology',
    category: TechCategory.PROGRAMMING_SOFTWARE,
    gradeOrLevel: 'Beginner',
    frameworkId: 'universal',
    termOrDuration: '12-Week Web Studio',
    learningObjectives: 'Learn semantic HTML5, modern CSS Grid/Flexbox, responsive design, JavaScript DOM interactivity, and React components.',
    expectedOutcomes: 'Learner builds responsive multi-section web interfaces and an interactive React + TypeScript application.',
    specs: [
      {
        moduleTitle: 'HTML5 & Modern CSS Architecture',
        week: 1,
        term: 'Weeks 1–4',
        title: 'Semantic Markup, Flexbox, CSS Grid & Responsive Breakpoints',
        subtopics: ['Accessible landmarks & forms', 'Flexbox alignment', 'Responsive CSS Grid cards'],
        objectives: 'Structure accessible pages and build mobile-first responsive layouts.',
        practical: 'Clone an editorial SaaS pricing and feature grid.',
        project: 'Personal Portfolio Landing Page (Desktop & Mobile verified).',
        classwork: 'Convert broken float layout to clean CSS Grid.',
        homework: 'Audit color contrast and mobile overflow at 375px.',
        assessment: 'Responsive layout inspection.',
        outcomes: 'Learner ships zero-overflow responsive layouts cleanly.',
      },
      {
        moduleTitle: 'JavaScript DOM & Async UI',
        week: 2,
        term: 'Weeks 5–8',
        title: 'DOM Events, Form Validation & Fetch API States',
        subtopics: ['Event delegation', 'Client-side validation UX', 'Loading / Error / Empty states'],
        objectives: 'Wire interactive controls and handle asynchronous fetch states gracefully.',
        practical: 'Interactive search filter & live form validator.',
        project: 'Dynamic Course Finder Web App.',
        classwork: 'Build accessible modal open/close & Escape key handler.',
        homework: 'Add localStorage persistence for saved bookmarks.',
        assessment: 'Interactive DOM test.',
        outcomes: 'Learner prevents dead clicks and handles async errors cleanly.',
      },
      {
        moduleTitle: 'React Components & Deployment',
        week: 3,
        term: 'Weeks 9–12',
        title: 'React Props, Hooks (useState/useEffect) & Production Build',
        subtopics: ['Component composition', 'Lifting state cleanly', 'Tailwind utility styling & Vite build'],
        objectives: 'Architect reusable React components and compile error-free production bundles.',
        practical: 'Interactive Kanban task tracker in React.',
        project: 'Capstone Responsive React Dashboard.',
        classwork: 'Refactor monolithic component into 3 focused child components.',
        homework: 'Verify TypeScript types and responsive polish.',
        assessment: 'Live React portfolio demo.',
        outcomes: 'Learner builds type-safe React applications ready for hosting.',
      },
    ],
  }),

  buildCourseTemplate({
    id: 'tpl_tech_fullstack_beginner',
    courseId: 'tech_prog_fullstack',
    courseTitle: 'Full-Stack Web Development',
    division: 'technology',
    category: TechCategory.PROGRAMMING_SOFTWARE,
    gradeOrLevel: 'Beginner',
    frameworkId: 'universal',
    termOrDuration: '16-Week Comprehensive Track',
    learningObjectives: 'Bridge browser interfaces, Express/Node REST APIs, database modeling, authentication, and deployment.',
    expectedOutcomes: 'Learner builds and deploys a complete authenticated full-stack web application with persistent database storage.',
    specs: [
      {
        moduleTitle: 'Frontend & UI Foundations',
        week: 1,
        term: 'Phase 1',
        title: 'HTML/CSS/TypeScript & React State Architecture',
        subtopics: ['Semantic UI components', 'Form state & validation', 'Client routing'],
        objectives: 'Create responsive multi-view frontend interfaces in React + TypeScript.',
        practical: 'Build reusable table, modal, and filter toolbar.',
        project: 'Client-side Student Directory Mockup.',
        classwork: 'Type-check API response interfaces.',
        homework: 'Add keyboard navigation and dark-mode contrast checks.',
        assessment: 'UI code review.',
        outcomes: 'Student structures modular typed React views.',
      },
      {
        moduleTitle: 'Backend APIs & Databases',
        week: 2,
        term: 'Phase 2',
        title: 'Node.js / Express Servers, REST Routes & Database Schemas',
        subtopics: ['Express middleware', 'Input validation & status codes', 'SQL/Firestore schema modeling'],
        objectives: 'Design secure CRUD endpoints backed by a persistent database.',
        practical: 'Build /api/items GET/POST/PATCH endpoints with strict validation.',
        project: 'RESTful Backend Service with Schema Guard.',
        classwork: 'Trace request lifecycle and HTTP error codes.',
        homework: 'Prevent unvalidated fields from reaching DB writes.',
        assessment: 'API integration test check.',
        outcomes: 'Student writes validated server routes separating client from secrets.',
      },
      {
        moduleTitle: 'Auth, Security & Production Deploy',
        week: 3,
        term: 'Phase 3',
        title: 'Authentication, Role Authorization & Full-Stack Capstone',
        subtopics: ['Token verification', 'Owner vs member access checks', 'Environment variables & build pipelines'],
        objectives: 'Enforce role-based permissions on server/DB and deploy the full-stack app.',
        practical: 'Wire sign-in + protected API route + audit trail.',
        project: 'End-to-End Full-Stack Portal Capstone.',
        classwork: 'Security checklist review (no exposed secrets, XSS-safe bindings).',
        homework: 'Prepare production build & live walkthrough.',
        assessment: 'Full-stack capstone defense.',
        outcomes: 'Student launches a secure full-stack application independently.',
      },
    ],
  }),

  buildCourseTemplate({
    id: 'tpl_tech_cybersec_beginner',
    courseId: 'tech_sec_fundamentals',
    courseTitle: 'Cybersecurity Fundamentals',
    division: 'technology',
    category: TechCategory.CYBERSECURITY,
    gradeOrLevel: 'Beginner',
    frameworkId: 'universal',
    termOrDuration: '10-Week Defensive Foundations',
    learningObjectives: 'Understand security principles (CIA triad), threat actors, authentication hygiene, encryption basics, and network defense.',
    expectedOutcomes: 'Learner performs structured risk assessments, configures strong authentication/MFA, and identifies phishing & common web vulnerabilities.',
    specs: [
      {
        moduleTitle: 'Core Security Principles & Threats',
        week: 1,
        term: 'Phase 1',
        title: 'Confidentiality, Integrity, Availability & Threat Landscape',
        subtopics: ['CIA triad real scenarios', 'Malware & ransomware vectors', 'Social engineering & phishing'],
        objectives: 'Classify security incidents against the CIA triad and spot phishing indicators.',
        practical: 'Analyze 6 real-world phishing email headers and URLs.',
        project: 'Personal & Family Digital Safety Playbook.',
        classwork: 'Classify 8 attack scenarios by CIA impact.',
        homework: 'Perform password & 2FA hygiene audit across 3 personal tools.',
        assessment: 'Threat classification quiz.',
        outcomes: 'Learner spots deceptive domains and applies defense-in-depth thinking.',
      },
      {
        moduleTitle: 'Cryptography & Identity Defense',
        week: 2,
        term: 'Phase 2',
        title: 'Hashing, Symmetric/Asymmetric Encryption & Access Control',
        subtopics: ['Hashing vs encryption', 'TLS HTTPS certificates', 'Least privilege & MFA'],
        objectives: 'Explain why passwords must be hashed and how HTTPS protects traffic in transit.',
        practical: 'Inspect website TLS certificates & verify SHA-256 file checksums.',
        project: 'Identity & Access Hardening Checklist for a small school.',
        classwork: 'Compare MD5/SHA-256 hashes and symmetric vs public keys.',
        homework: 'Write an RBAC permission matrix for 3 roles.',
        assessment: 'Cryptography & IAM checkpoint.',
        outcomes: 'Learner applies least-privilege and secure credential storage concepts.',
      },
      {
        moduleTitle: 'Network & App Security Basics',
        week: 3,
        term: 'Phase 3',
        title: 'Firewalls, Safe Browsing, Incident Logs & Security Case Study',
        subtopics: ['Firewall rules & ports', 'OWASP Top 10 overview', 'Incident reporting basics'],
        objectives: 'Interpret basic firewall/access logs and write a clear incident triage summary.',
        practical: 'Guided log-triage tabletop simulation.',
        project: 'Capstone Risk & Hardening Report for a Mock EdTech Platform.',
        classwork: 'Spot suspicious login anomalies in sample log CSV.',
        homework: 'Finalize remediation recommendations.',
        assessment: 'Tabletop incident evaluation.',
        outcomes: 'Learner communicates risks and mitigations clearly.',
      },
    ],
  }),

  buildCourseTemplate({
    id: 'tpl_tech_data_analysis_beginner',
    courseId: 'tech_data_analysis',
    courseTitle: 'Data Analysis',
    division: 'technology',
    category: TechCategory.DATA_AI,
    gradeOrLevel: 'Beginner',
    frameworkId: 'universal',
    termOrDuration: '12-Week Analytics Track',
    learningObjectives: 'Transform messy spreadsheets into clean datasets, compute descriptive KPIs, build honest visualizations, and deliver executive insights.',
    expectedOutcomes: 'Learner cleans multi-column datasets, summarizes KPIs using spreadsheets/SQL/Python, and presents an insights dashboard.',
    specs: [
      {
        moduleTitle: 'Data Cleaning & Preparation',
        week: 1,
        term: 'Phase 1',
        title: 'Data Types, Missing Values, Duplicates & Normalization',
        subtopics: ['Tidy data rules', 'Spotting outliers & duplicates', 'Consistent date/currency formats'],
        objectives: 'Audit raw CSV sheets and standardize messy records without losing signal.',
        practical: 'Clean a 200-row messy student attendance & sales spreadsheet.',
        project: 'Data Quality Audit Report.',
        classwork: 'Standardize dates and trim whitespace across 50 sample rows.',
        homework: 'Document 4 cleaning transformations on a practice dataset.',
        assessment: 'Cleaning accuracy check.',
        outcomes: 'Learner prepares reliable analysis-ready tables.',
      },
      {
        moduleTitle: 'Exploratory Metrics & Pivot Summaries',
        week: 2,
        term: 'Phase 2',
        title: 'Aggregations, Grouping, Ratios & Cohort Trends',
        subtopics: ['Mean vs median under skew', 'Pivot tables & percentage shares', 'Week-over-week comparisons'],
        objectives: 'Compute meaningful summary metrics avoiding misleading averages.',
        practical: 'Pivot table cohort analysis of monthly course completions.',
        project: 'Academic Cohort Performance Summary.',
        classwork: 'Compare mean vs median across skewed test scores.',
        homework: 'Build 3 pivot views answering stakeholder questions.',
        assessment: 'KPI calculation quiz.',
        outcomes: 'Learner picks median vs mean deliberately based on distribution shape.',
      },
      {
        moduleTitle: 'Visual Storytelling & Capstone',
        week: 3,
        term: 'Phase 3',
        title: 'Chart Selection, Dashboard Layout & Insight Brief',
        subtopics: ['Bar vs line vs scatter charts', 'Avoiding truncated axes', 'Executive takeaways'],
        objectives: 'Communicate quantitative findings visually with clear titles and actionable recommendations.',
        practical: 'Redesign 3 misleading charts into clear visuals.',
        project: 'Capstone End-to-End Analytics Report.',
        classwork: 'Write 1-sentence insight headlines above 3 charts.',
        homework: 'Prepare 5-minute data presentation deck.',
        assessment: 'Capstone portfolio evaluation.',
        outcomes: 'Learner delivers accurate, clear, visual analytical briefs.',
      },
    ],
  }),

  buildCourseTemplate({
    id: 'tpl_tech_uiux_beginner',
    courseId: 'tech_des_uiux',
    courseTitle: 'UI/UX Design',
    division: 'technology',
    category: TechCategory.GRAPHICS_DIGITAL_MEDIA,
    gradeOrLevel: 'Beginner',
    frameworkId: 'universal',
    termOrDuration: '12-Week Design Studio',
    learningObjectives: 'Master user flows, wireframing, typography/color hierarchy, accessible component design, and interactive prototyping.',
    expectedOutcomes: 'Learner designs a complete multi-screen responsive web/mobile prototype tested with real users.',
    specs: [
      {
        moduleTitle: 'UX Research & Information Architecture',
        week: 1,
        term: 'Phase 1',
        title: 'User Flows, Problem Framing & Low-Fidelity Wireframes',
        subtopics: ['User interviews & personas', 'Task flow mapping', 'Paper & wireframe sketching'],
        objectives: 'Map end-to-end user journeys before touching visual styling.',
        practical: 'Sketch 4-screen onboarding flow on dot-grid paper/Figma.',
        project: 'UX Flow & Wireframe Spec for a Student Learning App.',
        classwork: 'Critique friction points in a sample checkout flow.',
        homework: 'Interview 2 peers about study planner habits.',
        assessment: 'UX architecture review.',
        outcomes: 'Learner structures logical navigation and clear screen hierarchy.',
      },
      {
        moduleTitle: 'UI Systems & Accessibility',
        week: 2,
        term: 'Phase 2',
        title: 'Spacing Grids, Typography Scale, Contrast & Components',
        subtopics: ['8px spacing scale', 'WCAG AA contrast ratios', 'Reusable buttons/inputs/cards'],
        objectives: 'Build consistent component tokens and high-contrast interfaces.',
        practical: 'Build a mini Figma/UI component kit.',
        project: 'High-Fidelity Course Catalogue UI Screen Set.',
        classwork: 'Fix 5 contrast & alignment flaws in sample screen.',
        homework: 'Design desktop + mobile variants for 2 key screens.',
        assessment: 'UI craft & accessibility audit.',
        outcomes: 'Learner creates balanced, legible screens following spacing rules.',
      },
      {
        moduleTitle: 'Prototyping & Usability Testing',
        week: 3,
        term: 'Phase 3',
        title: 'Clickable Prototypes, User Testing & Case Study',
        subtopics: ['Interactive transitions', 'Task-based usability scripts', 'Iterating from feedback'],
        objectives: 'Conduct structured usability tests and refine designs based on evidence.',
        practical: 'Run a 3-task moderated usability test with classmates.',
        project: 'Capstone Portfolio Case Study & Interactive Prototype.',
        classwork: 'Synthesize usability observations into 3 priority fixes.',
        homework: 'Apply revisions and document before/after comparisons.',
        assessment: 'Capstone design critique.',
        outcomes: 'Learner defends design decisions using usability evidence.',
      },
    ],
  }),

  buildCourseTemplate({
    id: 'tpl_tech_robotics_beginner',
    courseId: 'tech_em_robotics',
    courseTitle: 'Robotics',
    division: 'technology',
    category: TechCategory.EMERGING_TECH,
    gradeOrLevel: 'Beginner',
    frameworkId: 'universal',
    termOrDuration: '12-Week Hands-On Lab',
    learningObjectives: 'Explore circuits, microcontrollers, sensor feedback loops, motor control, and autonomous robot behaviors.',
    expectedOutcomes: 'Learner wires safe sensor/motor circuits and programs an obstacle-avoiding or line-following robot.',
    specs: [
      {
        moduleTitle: 'Electronics & Microcontroller Basics',
        week: 1,
        term: 'Phase 1',
        title: 'Breadboards, LEDs, Resistors & Digital Outputs',
        subtopics: ['Voltage, current & polarity', 'Breadboard rails', 'Blinking & traffic-light code logic'],
        objectives: 'Assemble safe low-voltage breadboard circuits controlled by code.',
        practical: 'Build a 3-LED pedestrian traffic signal controller.',
        project: 'Programmable Morse-Code Signal Beacon.',
        classwork: 'Identify resistor/LED polarity and fix inverted circuit diagram.',
        homework: 'Write pseudocode for a timed crosswalk sequence.',
        assessment: 'Circuit safety & wiring check.',
        outcomes: 'Learner wires breadboards safely without short circuits.',
      },
      {
        moduleTitle: 'Sensors & Motor Actuation',
        week: 2,
        term: 'Phase 2',
        title: 'Ultrasonic Distance Sensors, Servos & DC Motor Drivers',
        subtopics: ['Analog vs digital sensor readings', 'PWM servo angles', 'H-bridge forward/reverse control'],
        objectives: 'Read distance/light sensors and trigger smooth servo or wheel responses.',
        practical: 'Smart automatic barrier gate triggered by ultrasonic distance.',
        project: 'Obstacle-Detection Sensor Module.',
        classwork: 'Calibrate distance thresholds in cm.',
        homework: 'Draw wiring schematic connecting sensor and motor driver.',
        assessment: 'Sensor calibration test.',
        outcomes: 'Learner implements clean sense → think → act control loops.',
      },
      {
        moduleTitle: 'Autonomous Robotics Capstone',
        week: 3,
        term: 'Phase 3',
        title: 'Chassis Assembly, Line/Obstacle Logic & Field Demo',
        subtopics: ['Differential steering', 'Tuning turn timings', 'Troubleshooting battery & sensor noise'],
        objectives: 'Integrate mechanical chassis, wiring, and navigation code into a working robot.',
        practical: 'Test run robot across a 3-turn obstacle course.',
        project: 'Autonomous Rover Capstone Demonstration.',
        classwork: 'Log sensor readings during 3 navigation trials.',
        homework: 'Write engineering reflection covering 1 bug fixed.',
        assessment: 'Live course navigation trial.',
        outcomes: 'Learner troubleshoots hardware and software systematically.',
      },
    ],
  }),
];

/**
 * Generates additional Grade-level Mathematics & Science templates cleanly so Primary 1–6 / JSS 1–3 / SS 1–3
 * all have thorough auto-assignable curricula while keeping some specialized electives intentionally un-templated
 * to allow testing missing-template admin alerts & custom template creation.
 */
function createDerivedAcademicTemplate(
  id: string,
  courseId: string,
  courseTitle: string,
  category: string,
  grade: AcademicGradeLevel | TechSkillLevel,
  frameworkId: CurriculumFrameworkScope,
  objectives: string,
  outcomes: string,
  topics: Array<{ title: string; term: string; week: number; unit: string; subtopics: string[] }>
): Omit<CurriculumTemplate, 'createdAt' | 'updatedAt'> {
  const isTech = courseId.startsWith('tech_');
  return buildCourseTemplate({
    id,
    courseId,
    courseTitle,
    division: isTech ? 'technology' : 'academic',
    category,
    gradeOrLevel: grade,
    frameworkId,
    termOrDuration: isTech ? '3 Phases (Core Skill Track)' : '3 Terms (Core Scheme of Work)',
    learningObjectives: objectives,
    expectedOutcomes: outcomes,
    specs: topics.map((t) => ({
      moduleTitle: t.unit,
      week: t.week,
      term: t.term,
      title: t.title,
      subtopics: t.subtopics,
      objectives: `Develop mastery of ${t.title.toLowerCase()} appropriate for ${grade}.`,
      practical: `Guided manipulative/problem-solving workshop on ${t.title}.`,
      project: `Applied ${grade} mini-project integrating ${t.subtopics[0] ?? t.title}.`,
      classwork: `Structured practice set covering ${t.title}.`,
      homework: `Independent reinforcement problems on ${t.title}.`,
      assessment: `Topic readiness checkpoint for ${t.title}.`,
      outcomes: `Learner demonstrates confident application of ${t.title}.`,
    })),
  });
}

const EXTRA_ACADEMIC_TEMPLATES: Array<
  Omit<CurriculumTemplate, 'createdAt' | 'updatedAt'>
> = [
  createDerivedAcademicTemplate(
    'tpl_mth_primary_2_ng_nerdc',
    'acad_mathematics',
    'Mathematics',
    'Core Sciences & Mathematics',
    'Primary 2',
    CurriculumFrameworkId.NG_NERDC,
    'Extend place value to 200, 2-digit addition/subtraction with regrouping, introductory multiplication, and halves/quarters.',
    'Students compute 2-digit sums with carrying, recall 2×/5×/10× facts, and tell time to quarter hours.',
    [
      { unit: 'Whole Numbers & Operations', term: 'Term 1', week: 1, title: 'Place Value to 200 & Skip Counting', subtopics: ['Hundreds/tens/units', 'Counting in 2s, 5s, 10s'] },
      { unit: 'Whole Numbers & Operations', term: 'Term 1', week: 2, title: '2-Digit Addition & Subtraction with Regrouping', subtopics: ['Column addition', 'Borrowing from tens'] },
      { unit: 'Fractions & Multiplication', term: 'Term 2', week: 3, title: 'Introductory Multiplication & 1/2, 1/4 Fractions', subtopics: ['Repeated addition', 'Sharing equally'] },
      { unit: 'Time & Measurement', term: 'Term 3', week: 4, title: 'Telling Time (Hour/Half/Quarter) & Centimeters', subtopics: ['Analog clock reading', 'Measuring with ruler'] },
    ]
  ),
  createDerivedAcademicTemplate(
    'tpl_mth_primary_3_ng_nerdc',
    'acad_mathematics',
    'Mathematics',
    'Core Sciences & Mathematics',
    'Primary 3',
    CurriculumFrameworkId.NG_NERDC,
    'Master 3-digit arithmetic, multiplication tables up to 12×12, basic division with remainders, and equivalent fractions.',
    'Students perform 3-digit operations, divide with remainders, and measure mass, capacity, and perimeter.',
    [
      { unit: '3-Digit Operations', term: 'Term 1', week: 1, title: 'Numbers to 1,000 & Expanded Notation', subtopics: ['Ordering 3-digit numbers', 'Roman numerals I–XX'] },
      { unit: 'Multiplication & Division', term: 'Term 2', week: 2, title: 'Multiplication & Short Division', subtopics: ['Times tables 2–12', 'Division with remainders'] },
      { unit: 'Fractions & Money', term: 'Term 2', week: 3, title: 'Equivalent Fractions & Naira Transactions', subtopics: ['Adding like fractions', 'Shopping change problems'] },
      { unit: 'Measurement', term: 'Term 3', week: 4, title: 'Perimeter, Mass (kg/g) & Capacity (L/mL)', subtopics: ['Rectangle perimeter', 'Reading measuring scales'] },
    ]
  ),
  createDerivedAcademicTemplate(
    'tpl_mth_primary_4_ng_nerdc',
    'acad_mathematics',
    'Mathematics',
    'Core Sciences & Mathematics',
    'Primary 4',
    CurriculumFrameworkId.NG_NERDC,
    'Operate with numbers up to 100,000, factors/multiples, improper fractions, decimals to hundredths, and symmetry/area.',
    'Students convert improper fractions, multiply 3-digit by 2-digit numbers, and compute rectangle area.',
    [
      { unit: 'Number & Factors', term: 'Term 1', week: 1, title: 'Place Value to 100,000, Factors & Multiples', subtopics: ['Divisibility rules', 'Common factors'] },
      { unit: 'Fractions & Decimals', term: 'Term 2', week: 2, title: 'Mixed Numbers, Improper Fractions & Tenths/Hundredths', subtopics: ['Converting fractions', 'Adding decimals'] },
      { unit: 'Geometry & Area', term: 'Term 3', week: 3, title: 'Area of Squares/Rectangles, Symmetry & Bar Charts', subtopics: ['L × W formula', 'Lines of symmetry'] },
    ]
  ),
  createDerivedAcademicTemplate(
    'tpl_mth_primary_6_ng_nerdc',
    'acad_mathematics',
    'Mathematics',
    'Core Sciences & Mathematics',
    'Primary 6',
    CurriculumFrameworkId.NG_NERDC,
    'Consolidate Primary preparation for Common Entrance / JSS transition covering ratios, proportions, indices, circles, and averages.',
    'Students solve ratio/proportion problems, compute circle area/circumference, and tackle multi-step Common Entrance problems.',
    [
      { unit: 'Ratio, Rate & Proportion', term: 'Term 1', week: 1, title: 'Direct/Inverse Proportion, Percentages & Interest', subtopics: ['Sharing in ratios', 'Percentage increase/decrease'] },
      { unit: 'Algebra & Indices', term: 'Term 2', week: 2, title: 'Indices Basics, Square Roots & Linear Word Problems', subtopics: ['Prime index form', 'Solving 2-step equations'] },
      { unit: 'Mensuration & Transition Review', term: 'Term 3', week: 3, title: 'Circles, Cylinders, Speed-Distance-Time & Mock Papers', subtopics: ['Circumference & area', 'Average speed problems'] },
    ]
  ),
  createDerivedAcademicTemplate(
    'tpl_mth_jss3_ng_nerdc',
    'acad_mathematics',
    'Mathematics',
    'Core Sciences & Mathematics',
    'JSS 3',
    CurriculumFrameworkId.NG_NERDC,
    'Prepare learners for BECE with simultaneous equations, factorizing quadratics, trigonometry basics, variation, and surface area/volume.',
    'Students solve simultaneous linear equations, apply trigonometry in right triangles, and complete BECE-style problems.',
    [
      { unit: 'Algebra & Variation', term: 'Term 1', week: 1, title: 'Simultaneous Linear Equations & Change of Subject', subtopics: ['Elimination & substitution', 'Direct & inverse variation'] },
      { unit: 'Quadratics & Trigonometry', term: 'Term 2', week: 2, title: 'Factorizing Quadratics & Introductory Sine/Cosine/Tangent', subtopics: ['Quadratic factors', 'Angles of elevation'] },
      { unit: 'Mensuration & BECE Prep', term: 'Term 3', week: 3, title: 'Cones, Spheres, Similar Shapes & BECE Revision', subtopics: ['Scale factors', 'Past-paper strategy'] },
    ]
  ),
  createDerivedAcademicTemplate(
    'tpl_mth_ss2_ng_nerdc',
    'acad_mathematics',
    'Mathematics',
    'Core Sciences & Mathematics',
    'SS 2',
    CurriculumFrameworkId.NG_NERDC,
    'Master surds, sequences/series (AP & GP), circle theorems, linear inequalities, coordinate geometry, and cumulative probability.',
    'Students prove and apply circle theorems, solve AP/GP sums, graph linear inequalities, and compute variance/standard deviation.',
    [
      { unit: 'Algebra, Surds & Series', term: 'Term 1', week: 1, title: 'Surds, Arithmetic & Geometric Progressions', subtopics: ['Rationalizing denominators', 'nth term & sum formulas'] },
      { unit: 'Circle Theorems & Coordinates', term: 'Term 2', week: 2, title: 'Circle Theorems, Tangents & Gradient/Distance Geometry', subtopics: ['Cyclic quadrilaterals', 'Equation of perpendicular lines'] },
      { unit: 'Inequalities, Stats & Probability', term: 'Term 3', week: 3, title: 'Linear Programming Regions, Ogives & Combined Probability', subtopics: ['Shading feasible regions', 'Tree diagrams'] },
    ]
  ),
  createDerivedAcademicTemplate(
    'tpl_mth_ss3_ng_nerdc',
    'acad_mathematics',
    'Mathematics',
    'Core Sciences & Mathematics',
    'SS 3',
    CurriculumFrameworkId.NG_NERDC,
    'Complete Senior Secondary syllabus with matrices, differentiation/integration basics, longitude & latitude, and WAEC/NECO mastery.',
    'Students solve calculus rates/areas, spherical earth distance problems, and score confidently on WAEC/JAMB mock exams.',
    [
      { unit: 'Matrices & Calculus', term: 'Term 1', week: 1, title: '2×2 Matrices, Differentiation & Basic Integration', subtopics: ['Determinants & inverses', 'Stationary points & area under curve'] },
      { unit: 'Earth Geometry & Finance', term: 'Term 2', week: 2, title: 'Latitude/Longitude Distances & Depreciation/Annuities', subtopics: ['Great-circle arcs', 'Financial math'] },
      { unit: 'WAEC & JAMB Mastery', term: 'Term 3', week: 3, title: 'Comprehensive Past-Paper Synthesis & Proof Writing', subtopics: ['Objective speed drills', 'Theory marking scheme accuracy'] },
    ]
  ),
  createDerivedAcademicTemplate(
    'tpl_bsc_jss1_ng_nerdc',
    'acad_basic_science',
    'Basic Science',
    'Core Sciences & Mathematics',
    'JSS 1',
    CurriculumFrameworkId.NG_NERDC,
    'Bridge primary inquiry to structured laboratory science covering living/non-living classification, matter, sanitation, and space.',
    'Students practice lab safety, classify matter and organisms, and explain solar system phenomena.',
    [
      { unit: 'Scientific Method & Matter', term: 'Term 1', week: 1, title: 'Science Lab Safety, Measurement & States of Matter', subtopics: ['Apparatus handling', 'Particle model of matter'] },
      { unit: 'Health & Living Systems', term: 'Term 2', week: 2, title: 'Living Cells, Nutrition & Environmental Sanitation', subtopics: ['Characteristics of life', 'Disease prevention'] },
      { unit: 'Energy & Earth in Space', term: 'Term 3', week: 3, title: 'Forces, Renewable Energy & The Solar System', subtopics: ['Gravitational pull', 'Rotation & eclipses'] },
    ]
  ),
  createDerivedAcademicTemplate(
    'tpl_cmp_jss1_ng_nerdc',
    'acad_computer_studies',
    'Computer Studies / Digital Literacy',
    'Applied & Technical Studies',
    'JSS 1',
    CurriculumFrameworkId.NG_NERDC,
    'Introduce computer evolution, data vs information, hardware/software classification, keyboard mastery, and safe digital ethics.',
    'Students identify input/output/storage hardware, format documents cleanly, and practice responsible internet citizenship.',
    [
      { unit: 'Computing Foundations', term: 'Term 1', week: 1, title: 'Historical Generations of Computers & Data vs Information', subtopics: ['Early counting tools', 'IPO cycle'] },
      { unit: 'Hardware & Software', term: 'Term 2', week: 2, title: 'System Unit, Peripherals, Operating Systems & Utilities', subtopics: ['RAM vs ROM', 'System vs application software'] },
      { unit: 'Digital Productivity & Ethics', term: 'Term 3', week: 3, title: 'Word Processing, Keyboarding & Cyber Ethics', subtopics: ['Ergonomics', 'Data privacy & safe conduct'] },
    ]
  ),
  createDerivedAcademicTemplate(
    'tpl_bio_ss1_ng_nerdc',
    'acad_biology',
    'Biology',
    'Core Sciences & Mathematics',
    'SS 1',
    CurriculumFrameworkId.NG_NERDC,
    'Establish Senior Secondary biology foundations in cell structure, classification, nutrition, ecosystems, and microscope technique.',
    'Students prepare wet-mount slides, classify phyla cleanly, and explain nutrient cycles and enzyme activity.',
    [
      { unit: 'Cell Biology & Classification', term: 'Term 1', week: 1, title: 'Microscopy, Cell Organelles & Five-Kingdom Classification', subtopics: ['Prokaryotes vs eukaryotes', 'Diffusion & osmosis'] },
      { unit: 'Nutrition & Energetics', term: 'Term 2', week: 2, title: 'Photosynthesis, Food Tests & Cellular Respiration', subtopics: ['Biuret/Benedict/Iodine tests', 'Aerobic vs anaerobic'] },
      { unit: 'Ecology & Conservation', term: 'Term 3', week: 3, title: 'Biomes, Food Webs, Population Sampling & Nutrient Cycles', subtopics: ['Quadrat sampling', 'Carbon & nitrogen cycles'] },
    ]
  ),
  createDerivedAcademicTemplate(
    'tpl_tech_genai_beginner',
    'tech_ai_genai',
    'Generative AI',
    TechCategory.DATA_AI,
    'Beginner',
    'universal',
    'Understand how Large Language Models generate text/media, engineer structured prompts, verify hallucinations, and apply AI responsibly.',
    'Learner evaluates AI outputs critically, writes multi-constraint prompts, and builds an educational or productivity AI workflow.',
    [
      { unit: 'Foundations of Generative Models', term: 'Phase 1', week: 1, title: 'Tokens, Context Windows & How LLMs Predict Outputs', subtopics: ['Text & multimodal tokens', 'Capabilities vs limitations'] },
      { unit: 'Structured Prompting & Verification', term: 'Phase 2', week: 2, title: 'Role Framing, Few-Shot Examples & Fact Checking', subtopics: ['Spotting hallucinations', 'Citation verification'] },
      { unit: 'Applied Workflows & Ethics', term: 'Phase 3', week: 3, title: 'Academic/Coding Workflows, Privacy & Responsible Capstone', subtopics: ['Data privacy boundaries', 'Workflow automation design'] },
    ]
  ),
  createDerivedAcademicTemplate(
    'tpl_tech_computer_networking_beginner',
    'tech_it_networking',
    'Computer Networking',
    TechCategory.NETWORKING_IT_SUPPORT,
    'Beginner',
    'universal',
    'Demystify how packets travel across local networks and the internet using IP addressing, DNS, routers, switches, and diagnostic commands.',
    'Learner explains the OSI/TCP-IP layers, calculates basic subnets, and troubleshoots connectivity with ping/traceroute/nslookup.',
    [
      { unit: 'Network Models & Media', term: 'Phase 1', week: 1, title: 'LAN/WAN Topologies, Cabling & OSI / TCP-IP Layers', subtopics: ['Switches vs routers', 'Ethernet & Wi-Fi bands'] },
      { unit: 'Addressing & Core Protocols', term: 'Phase 2', week: 2, title: 'IPv4 Addressing, Subnet Masks, DHCP & DNS Resolution', subtopics: ['Private vs public IPs', 'Ports (80, 443, 22, 53)'] },
      { unit: 'Diagnostics & Security', term: 'Phase 3', week: 3, title: 'Ping, Traceroute, Packet Basics & Home/School Network Hardening', subtopics: ['Connectivity troubleshooting', 'WPA3 & VLAN overview'] },
    ]
  ),
  createDerivedAcademicTemplate(
    'tpl_tech_html_css_beginner',
    'tech_prog_html_css',
    'HTML and CSS',
    TechCategory.PROGRAMMING_SOFTWARE,
    'Beginner',
    'universal',
    'Learn semantic HTML5 document structure, accessible forms, modern CSS box model, Flexbox/Grid layouts, and responsive design.',
    'Learner authors clean semantic HTML and builds responsive multi-section web pages from scratch.',
    [
      { unit: 'Semantic HTML5', term: 'Phase 1', week: 1, title: 'Document Structure, Links, Media & Accessible Forms', subtopics: ['Headings & landmarks', 'Alt attributes & labels'] },
      { unit: 'Styling & Layout Systems', term: 'Phase 2', week: 2, title: 'CSS Box Model, Typography, Colors & Flexbox', subtopics: ['Padding vs margin', 'Flex justification & wrapping'] },
      { unit: 'Responsive CSS Grid Capstone', term: 'Phase 3', week: 3, title: 'CSS Grid Templates, Media Queries & Multi-Page Portfolio', subtopics: ['Mobile-first breakpoints', 'Hover & focus transitions'] },
    ]
  ),
];

export const ALL_SEED_CURRICULUM_TEMPLATES: Array<
  Omit<CurriculumTemplate, 'createdAt' | 'updatedAt'>
> = [...SEED_CURRICULUM_TEMPLATES, ...EXTRA_ACADEMIC_TEMPLATES];
