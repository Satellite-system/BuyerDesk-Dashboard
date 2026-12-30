// Reference lists shared by the API, validation, sample data and the client (via GET /api/meta).

export const COUNTRIES = [
  { name: 'United States', code: 'US', dial: '+1', w: 30, cities: ['New York', 'Dallas', 'Chicago', 'San Jose', 'Atlanta', 'Seattle'] },
  { name: 'United Kingdom', code: 'GB', dial: '+44', w: 10, cities: ['London', 'Manchester', 'Birmingham', 'Leeds'] },
  { name: 'Canada', code: 'CA', dial: '+1', w: 9, cities: ['Toronto', 'Vancouver', 'Montreal', 'Calgary'] },
  { name: 'India', code: 'IN', dial: '+91', w: 8, cities: ['Bengaluru', 'Hyderabad', 'Pune', 'Chennai'] },
  { name: 'Germany', code: 'DE', dial: '+49', w: 7, cities: ['Berlin', 'Munich', 'Frankfurt', 'Hamburg'] },
  { name: 'Australia', code: 'AU', dial: '+61', w: 6, cities: ['Sydney', 'Melbourne', 'Brisbane'] },
  { name: 'United Arab Emirates', code: 'AE', dial: '+971', w: 6, cities: ['Dubai', 'Abu Dhabi'] },
  { name: 'Singapore', code: 'SG', dial: '+65', w: 5, cities: ['Singapore'] },
  { name: 'Netherlands', code: 'NL', dial: '+31', w: 4, cities: ['Amsterdam', 'Rotterdam', 'Utrecht'] },
  { name: 'Ireland', code: 'IE', dial: '+353', w: 4, cities: ['Dublin', 'Cork'] },
];
export const COUNTRY_ALIASES = { usa: 'United States', us: 'United States', america: 'United States', uk: 'United Kingdom', gb: 'United Kingdom', england: 'United Kingdom', uae: 'United Arab Emirates', ae: 'United Arab Emirates', holland: 'Netherlands' };

export const INDUSTRIES = ['IT Services', 'Healthcare', 'Banking & Finance', 'Manufacturing', 'Retail & E-commerce', 'Logistics', 'Telecom', 'Insurance'];
export const SIZES = ['1-50', '51-200', '201-1000', '1001-5000', '5000+'];
export const TITLES = ['HR Manager', 'Talent Acquisition Lead', 'Recruiting Manager', 'Hiring Manager', 'VP Engineering', 'Director of IT', 'Procurement Manager', 'Vendor Manager', 'CTO'];
export const ROLES = ['Java Developer', '.NET Developer', 'Data Engineer', 'DevOps Engineer', 'QA Analyst', 'Salesforce Developer', 'Business Analyst', 'Registered Nurse', 'Project Manager', 'Cloud Architect', 'SAP Consultant', 'Python Developer'];
export const ENGAGEMENT = ['C2C', 'W2', 'Full-time', 'Contract-to-hire'];
export const SOURCES = ['API', 'Manual', 'Import'];
export const PIPELINE = ['New', 'Contacted', 'Responded', 'Meeting', 'Client'];
export const VERIFICATION = ['Verified', 'Unverified', 'Invalid'];
export const RESEARCH_SOURCES = ['LinkedIn company page', 'Company careers page', 'Job board posting', 'Company website / contact page', 'Google search', 'Referral / network'];

/** Importable / mappable buyer fields. */
export const FIELDS = [
  { key: 'company', label: 'Company', required: true, aliases: ['company', 'company name', 'organization', 'organisation', 'account', 'account name', 'employer', 'buyer', 'client'] },
  { key: 'contact', label: 'Contact name', aliases: ['contact', 'contact name', 'name', 'full name', 'person', 'decision maker'] },
  { key: 'title', label: 'Job title', aliases: ['title', 'job title', 'designation', 'position', 'role title'] },
  { key: 'email', label: 'Email', aliases: ['email', 'e-mail', 'email address', 'work email', 'mail'] },
  { key: 'phone', label: 'Phone', aliases: ['phone', 'phone number', 'mobile', 'telephone', 'tel', 'contact number'] },
  { key: 'linkedin', label: 'LinkedIn URL', aliases: ['linkedin', 'linkedin url', 'linkedin profile', 'profile url'] },
  { key: 'website', label: 'Website', aliases: ['website', 'domain', 'company website', 'url', 'web'] },
  { key: 'country', label: 'Country', required: true, aliases: ['country', 'nation', 'location country', 'hq country'] },
  { key: 'city', label: 'City', aliases: ['city', 'town', 'location', 'location city'] },
  { key: 'industry', label: 'Industry', aliases: ['industry', 'sector', 'vertical'] },
  { key: 'size', label: 'Company size', aliases: ['size', 'company size', 'employees', 'headcount', 'employee count'] },
  { key: 'roles', label: 'Hiring roles', aliases: ['roles', 'hiring roles', 'requirements', 'open roles', 'positions', 'skills'] },
  { key: 'engagement', label: 'Engagement type', aliases: ['engagement', 'engagement type', 'employment type', 'tax term', 'contract type'] },
  { key: 'notes', label: 'Notes', aliases: ['notes', 'note', 'comments', 'remarks'] },
];

/** Every column that can be exported. */
export const EXPORT_COLUMNS = [
  ...FIELDS.map(({ key, label }) => ({ key, label })),
  { key: 'source', label: 'Source' },
  { key: 'pipeline', label: 'Pipeline stage' },
  { key: 'verification', label: 'Verification' },
  { key: 'addedAt', label: 'Added on' },
  { key: 'lastContacted', label: 'Last contacted' },
  { key: 'researchSources', label: 'Research sources' },
];

export const DAY = 864e5;
