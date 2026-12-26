export type SiteContentSectionId = 'hero' | 'about' | 'contact' | 'footer';

export interface SiteContentFieldDef {
  readonly key: string;
  readonly label: string;
  readonly section: SiteContentSectionId;
  readonly type: 'text' | 'textarea' | 'url' | 'email';
  readonly placeholder?: string;
  readonly helpText?: string;
  readonly defaultValue: string;
}

export const SITE_CONTENT_SECTIONS: readonly {
  id: SiteContentSectionId;
  label: string;
  description: string;
}[] = [
  {
    id: 'hero',
    label: 'Hero Banner',
    description: 'Homepage headline, tagline, district eyebrow, and primary call-to-action labels.',
  },
  {
    id: 'about',
    label: 'About, Mission & Vision',
    description: 'Mission statement, vision statement, journey heading, and charter heritage copy.',
  },
  {
    id: 'contact',
    label: 'Contact & Social Links',
    description: 'Official email, phone, address, and social media URLs shown across the site.',
  },
  {
    id: 'footer',
    label: 'Footer & Club Identity',
    description: 'Footer description, motto badge, copyright label, and affiliation pill.',
  },
] as const;

export const SITE_CONTENT_FIELDS: readonly SiteContentFieldDef[] = [
  // HERO
  {
    key: 'hero_eyebrow',
    label: 'Hero Eyebrow Text',
    section: 'hero',
    type: 'text',
    defaultValue: 'Lions Clubs International District 306 • Sri Lanka',
  },
  {
    key: 'hero_title_line1',
    label: 'Hero Headline (White Line)',
    section: 'hero',
    type: 'text',
    defaultValue: 'Lions Club of',
  },
  {
    key: 'hero_title_highlight',
    label: 'Hero Headline (Gold Highlight)',
    section: 'hero',
    type: 'text',
    defaultValue: 'Balangoda',
  },
  {
    key: 'hero_tagline',
    label: 'Hero Tagline',
    section: 'hero',
    type: 'text',
    defaultValue: '“We Serve” — Serving with Dignity and Purpose',
  },
  {
    key: 'hero_purpose',
    label: 'Hero Purpose Description',
    section: 'hero',
    type: 'textarea',
    defaultValue:
      'Dedicated to uplifting underprivileged communities across rural Balangoda through sustainable health camps, literacy programs, ecological restoration, and emergency assistance.',
  },
  {
    key: 'hero_cta_primary',
    label: 'Primary Button Label',
    section: 'hero',
    type: 'text',
    defaultValue: 'Explore Our Projects',
  },
  {
    key: 'hero_cta_secondary',
    label: 'Secondary Button Label',
    section: 'hero',
    type: 'text',
    defaultValue: 'Join as a Volunteer',
  },

  // ABOUT / MISSION & VISION / HERITAGE
  {
    key: 'about_eyebrow',
    label: 'About Eyebrow Text',
    section: 'about',
    type: 'text',
    defaultValue: 'Discovery & Impact',
  },
  {
    key: 'about_heading_prefix',
    label: 'About Heading (Main)',
    section: 'about',
    type: 'text',
    defaultValue: 'Our Journey Through',
  },
  {
    key: 'about_heading_accent',
    label: 'About Heading (Maroon Italic Accent)',
    section: 'about',
    type: 'text',
    defaultValue: 'Collective Service',
  },
  {
    key: 'about_quote',
    label: 'About Highlight Quote',
    section: 'about',
    type: 'textarea',
    defaultValue:
      'Guided by over a century of Lions Clubs International service and firmly rooted in the immediate humanitarian priorities of the Balangoda region in District 306.',
  },
  {
    key: 'about_mission',
    label: 'Mission Statement',
    section: 'about',
    type: 'textarea',
    defaultValue:
      'To empower volunteers to serve the community of Balangoda, meet humanitarian needs, encourage peace, and promote understanding through philanthropic programs.',
  },
  {
    key: 'about_mission_note',
    label: 'Mission Supporting Note',
    section: 'about',
    type: 'textarea',
    defaultValue:
      'Empowerment through direct humanitarian action across Balangoda, uniting volunteers, medical professionals, and educators.',
  },
  {
    key: 'about_vision',
    label: 'Vision Statement',
    section: 'about',
    type: 'textarea',
    defaultValue:
      'To be the recognized leader in community and humanitarian service across the Balangoda and Sabaragamuwa region, fostering a thriving society where dignity and care reach every citizen.',
  },
  {
    key: 'about_vision_note',
    label: 'Vision Supporting Note',
    section: 'about',
    type: 'textarea',
    defaultValue:
      'A resilient, healthy, and educated community where every child and elder is supported with dignity.',
  },
  {
    key: 'heritage_heading',
    label: 'Heritage Section Heading',
    section: 'about',
    type: 'text',
    defaultValue: 'The Story of Lions Club of Balangoda',
  },
  {
    key: 'heritage_summary',
    label: 'Heritage Summary Paragraph',
    section: 'about',
    type: 'textarea',
    defaultValue:
      'Chartered under Lions Clubs International District 306, the Lions Club of Balangoda brings together committed community leaders, professionals, and volunteers united by one timeless motto: "We Serve". For years, the club has operated as a pillar of compassionate civic leadership in Balangoda, addressing humanitarian challenges where public resources fall short.',
  },
  {
    key: 'heritage_region',
    label: 'Region Served',
    section: 'about',
    type: 'text',
    defaultValue: 'Balangoda, Imbulpe, Weligepola, and surrounding Sabaragamuwa foothills',
  },

  // CONTACT & SOCIAL LINKS
  {
    key: 'contact_email',
    label: 'Official Email Address',
    section: 'contact',
    type: 'email',
    defaultValue: 'lionsbalangoda@gmail.com',
  },
  {
    key: 'contact_phone',
    label: 'Official Phone Number',
    section: 'contact',
    type: 'text',
    placeholder: '+94 45 228 7000',
    defaultValue: '',
  },
  {
    key: 'contact_address',
    label: 'Secretariat Street Address',
    section: 'contact',
    type: 'text',
    defaultValue: 'Balangoda Secretariat, Main Street',
  },
  {
    key: 'contact_city',
    label: 'City & Province',
    section: 'contact',
    type: 'text',
    defaultValue: 'Balangoda, Sabaragamuwa Province',
  },
  {
    key: 'contact_country',
    label: 'Country',
    section: 'contact',
    type: 'text',
    defaultValue: 'Sri Lanka',
  },
  {
    key: 'social_facebook',
    label: 'Facebook URL',
    section: 'contact',
    type: 'url',
    placeholder: 'https://facebook.com/lionsclubbalangoda',
    defaultValue: '',
  },
  {
    key: 'social_instagram',
    label: 'Instagram URL',
    section: 'contact',
    type: 'url',
    placeholder: 'https://instagram.com/lionsclubbalangoda',
    defaultValue: '',
  },
  {
    key: 'social_youtube',
    label: 'YouTube URL',
    section: 'contact',
    type: 'url',
    placeholder: 'https://youtube.com/@lionsclubbalangoda',
    defaultValue: '',
  },
  {
    key: 'social_linkedin',
    label: 'LinkedIn URL',
    section: 'contact',
    type: 'url',
    placeholder: 'https://linkedin.com/company/lions-club-balangoda',
    defaultValue: '',
  },
  {
    key: 'social_whatsapp',
    label: 'WhatsApp Channel / Group URL',
    section: 'contact',
    type: 'url',
    placeholder: 'https://whatsapp.com/channel/...',
    defaultValue: '',
  },

  // FOOTER
  {
    key: 'club_name',
    label: 'Club Name',
    section: 'footer',
    type: 'text',
    defaultValue: 'Lions Club of Balangoda',
  },
  {
    key: 'club_district',
    label: 'District Label',
    section: 'footer',
    type: 'text',
    defaultValue: 'Lions Clubs International District 306',
  },
  {
    key: 'club_motto',
    label: 'Club Motto',
    section: 'footer',
    type: 'text',
    defaultValue: 'We Serve',
  },
  {
    key: 'footer_description',
    label: 'Footer Description',
    section: 'footer',
    type: 'textarea',
    defaultValue:
      'Dedicated to uplifting the community of Balangoda through humanitarian service across healthcare, education, environmental preservation, and disaster relief.',
  },
  {
    key: 'footer_affiliation',
    label: 'Footer Affiliation Pill',
    section: 'footer',
    type: 'text',
    defaultValue: 'Lions Clubs International • District 306',
  },
] as const;

export type SiteContentMap = Record<string, string>;

export const SITE_CONTENT_DEFAULTS: SiteContentMap = Object.fromEntries(
  SITE_CONTENT_FIELDS.map((field) => [field.key, field.defaultValue])
);

export const VALID_SITE_CONTENT_KEYS = new Set(SITE_CONTENT_FIELDS.map((field) => field.key));
export const URL_SITE_CONTENT_KEYS = new Set(
  SITE_CONTENT_FIELDS.filter((field) => field.type === 'url').map((field) => field.key)
);
