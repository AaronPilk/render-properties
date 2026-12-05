// Resource guides for the public site. Each guide opens with a short answer,
// carries a visible byline and dates, and ends with questions that match its
// FAQPage data. Guides are general education: they describe how Render works
// today and never promise leads, prices, territory rights or outcomes.
// Regulatory references link to the primary public source.
const published = '2026-12-04'
const team = 'Render Properties team'
const signUp = '/app/sign-in?start=account'

export const guides = [
  {
    path: '/resources/building-an-agent-referral-network',
    title: 'How Loan Officers Build an Agent Referral Network | Render',
    description: 'A practical guide for loan officers on finding, meeting and keeping real estate agent partners, with the conversations and habits that build trust.',
    eyebrow: 'Professional guide', category: 'professionals', published, author: team,
    heading: 'How loan officers build a real estate agent network that lasts.',
    intro: 'Agent relationships are built one conversation at a time. This guide covers who to meet, what to say, and the habits that turn an introduction into a working partnership.',
    answer: 'Start with a small group of agents who work the areas and clients you serve, offer something useful before you ask for anything, and be reliable every time a file is in motion. Consistency and clear communication matter more than volume.',
    heroImage: '/media/patio-coffee.webp', imageAlt: 'Two real estate agents talking over coffee at a sidewalk cafe',
    sections: [
      { heading: 'Know who you are looking for', paragraphs: [
        'A useful network is not the longest list of names. It is a group of agents whose clients, price points and neighborhoods overlap with the loans you do well. Before reaching out, write down the areas you cover, the loan types you know best and the kinds of buyers you enjoy helping. That short description makes it easier to recognize a good fit and easier for an agent to understand why you are reaching out.',
        'Look at how an agent works, not only how much they sell. Some agents focus on first-time buyers who need patient explanation. Others work relocation clients on tight timelines, or investors who need quick answers. Each of those relationships asks something different of a loan officer.',
      ] },
      { heading: 'Make the first conversation about them', paragraphs: [
        'An introduction lands better when it is specific. Mention the area you both work in, the kind of client you think you could help together, and how you like to communicate. Ask how they prefer to receive updates and what has gone wrong with lenders in the past. Most agents remember a loan officer who listened.',
        'Offer something concrete. That might be a clear explanation of a program their buyers ask about, a dependable turnaround on preapproval questions, or simply a promise to call back the same day. Keep it truthful and keep it small enough to deliver every time.',
      ], items: [
        { title: 'Be specific', text: 'Name the area, the client type and the way you work. Generic introductions are easy to ignore.' },
        { title: 'Ask before you pitch', text: 'Learn how the agent works and what they need from a lender before describing your services.' },
        { title: 'Promise what you can repeat', text: 'Reliable small commitments build more trust than one impressive favor.' },
      ] },
      { heading: 'Stay in touch without being noise', paragraphs: [
        'Relationships fade when the only contact happens during a transaction. Check in when you have something worth sharing: a change in a loan program, a question about a listing their buyer is considering, or a follow-up on a client you both helped. Short, useful messages are better than frequent generic ones.',
        'Keep notes on what each partner cares about and how they like to hear from you. In Render, accepted connections can message each other in one place, so the history of a working relationship is easy to find on your phone or computer.',
      ] },
      { heading: 'Keep the partnership above board', paragraphs: [
        'Real estate and lending referrals are regulated. The Real Estate Settlement Procedures Act (RESPA) and its rules, including Regulation X, prohibit giving or accepting fees, kickbacks or other things of value in exchange for referrals of settlement service business on federally related mortgage loans. Build relationships on service and communication, and check any co-marketing or shared-cost arrangement with your compliance team before you agree to it.',
        'Respect the consumer at every step. A borrower chooses their own lender and agent, and sharing a person’s contact details or reaching out to them needs the right permission. A professional connection, in Render or anywhere else, is not permission to contact someone’s clients.',
      ] },
      { heading: 'Where Render fits', paragraphs: [
        'Render gives approved loan officers a private member directory to search for agents by city, state or ZIP code within a chosen radius, send connection requests, and message the agents who accept. Profiles help both sides understand who they are talking to before the first call.',
        'Render does not guarantee that a connection will lead to referrals or business. It gives you a professional place to meet, talk and keep track of the work you do together.',
      ] },
    ],
    faqs: [
      { question: 'How many agent partners should a loan officer have?', answer: 'There is no right number. A small group of agents you serve well is usually more valuable than a long list of names you rarely speak with. Grow the group at a pace that lets you stay responsive.' },
      { question: 'What should I say when I first contact an agent?', answer: 'Be specific about the area and client type you both serve, ask how they like to work with lenders, and offer one concrete, repeatable commitment such as same-day callbacks.' },
      { question: 'Can I pay an agent for referrals?', answer: 'Generally no. RESPA and Regulation X prohibit giving or accepting a fee, kickback or thing of value for referrals of settlement service business on federally related mortgage loans. Ask your compliance team before entering any marketing or cost-sharing arrangement.' },
      { question: 'Does connecting with an agent on Render guarantee referrals?', answer: 'No. A connection lets you message an agent in the workspace. It does not promise referrals, leads or any business outcome.' },
      { question: 'Who can search the Render directory?', answer: 'The member directory is available to signed-in members with an approved professional role. Members choose whether their own listing is published.' },
    ],
    sources: [
      { href: 'https://www.consumerfinance.gov/rules-policy/regulations/1024/14/', label: 'CFPB: Regulation X § 1024.14, prohibition against kickbacks and unearned fees' },
      { href: 'https://www.consumerfinance.gov/compliance/compliance-resources/mortgage-resources/real-estate-settlement-procedures-act/', label: 'CFPB: Real Estate Settlement Procedures Act resources' },
    ],
    related: [{ href: '/for-loan-officers', label: 'Render for loan officers' }, { href: '/professional-connections', label: 'How connections work' }, { href: '/resources/lender-agent-collaboration', label: 'Lender and agent collaboration guide' }, { href: '/resources/writing-a-professional-profile', label: 'Writing a professional profile' }],
    cta: { title: 'Find agents who work your area.', text: 'Create your account, request the loan officer role and search the member directory by location.', label: 'Create your account', href: signUp },
  },
  {
    path: '/resources/responding-to-new-leads',
    title: 'How to Respond to a New Real Estate or Mortgage Lead | Render',
    description: 'What to do in the first hours after a new lead arrives: check your permissions, reach out with purpose, agree on a next step and record what happened.',
    eyebrow: 'Professional guide', category: 'professionals', published, author: team,
    heading: 'What to do when a new lead arrives.',
    intro: 'The first response shapes how a person feels about working with you. A calm, prepared and timely reply usually matters more than a perfect script.',
    answer: 'Confirm the lead is yours and how you are allowed to contact the person, respond promptly with a clear reason for reaching out, and agree on one next step. Then record the status and your notes so nothing is lost.',
    heroImage: '/media/evening-reply.webp', imageAlt: 'A real estate agent replying to a new message on her laptop at a home office desk',
    sections: [
      { heading: 'Before you reach out', sequence: true, paragraphs: [
        'A few minutes of preparation prevents the most common mistakes: two professionals calling the same person, reaching out through a channel the person did not agree to, or asking questions they already answered.',
      ], items: [
        { title: 'Confirm it is assigned to you', text: 'Open the lead and check that you are the person responsible for the next step.' },
        { title: 'Check how you may contact them', text: 'Review the contact details you can see and any recorded preferences or permissions.' },
        { title: 'Read what they asked for', text: 'Note their stated goal, location and timing so your first message is relevant.' },
      ] },
      { heading: 'Respond promptly, and with purpose', paragraphs: [
        'People who ask for help usually expect to hear back soon, and a timely reply shows you take the request seriously. Speed is not a license to be pushy, though. Introduce yourself, explain how you received their request, and refer to what they asked about.',
        'Keep the first message short. Offer a clear next step, such as a brief call at a time that suits them, and make it easy to say no or to choose a different time. If you cannot reach them, leave one clear message rather than many.',
      ] },
      { heading: 'Make the first conversation useful', paragraphs: [
        'Ask open questions about what they are trying to do and when. A buyer might be months away from a purchase or already have a home in mind. A homeowner considering a refinance might want to understand costs before anything else. Let their answers set the pace.',
        'Be honest about what you can and cannot help with. If the request belongs with a different kind of professional, say so and, where appropriate and permitted, explain how they can find the right help.',
      ], items: [
        { title: 'Listen first', text: 'Let the person explain their goal and timing before you describe your services.' },
        { title: 'Agree on one next step', text: 'Leave every conversation with a clear action, an owner and a time.' },
        { title: 'Respect the pace', text: 'A person early in their plans needs information, not pressure.' },
      ] },
      { heading: 'Record what happened', paragraphs: [
        'Update the lead’s status and write a short note right after each contact. Good notes record the outcome and the agreed next step without unnecessary sensitive detail. They help you pick up where you left off and make handoffs clearer.',
        'In Render, members with access to a lead can update its status and keep private notes that only the author sees while they have access. A loan officer can also assign an eligible connected agent when the lead calls for one.',
      ] },
      { heading: 'Keep outreach permission-based', paragraphs: [
        'Automated calls and texts are regulated, and many people have stated preferences about how they want to be contacted. An assigned lead is not, by itself, permission to add someone to automated or promotional outreach. Follow the permissions recorded for the lead and your organization’s policies.',
      ] },
    ],
    faqs: [
      { question: 'How quickly should I respond to a new lead?', answer: 'As promptly as you reasonably can during appropriate hours. A timely, relevant first message shows respect for the person’s request. Prepare first so the response is accurate.' },
      { question: 'What should my first message include?', answer: 'Your name and role, how you received their request, a reference to what they asked about, and one easy next step such as a short call at a time that suits them.' },
      { question: 'What if the person does not reply?', answer: 'Leave a clear, polite message and follow up at a reasonable interval through a channel you are permitted to use. Record each attempt so the history is clear.' },
      { question: 'Does Render contact leads automatically?', answer: 'No. Assigning a lead in Render does not call, text or email the person. Professionals decide how to follow up within the permissions recorded for the lead.' },
      { question: 'Who can see my lead notes in Render?', answer: 'Private notes are shown to their author while that person has access to the lead.' },
    ],
    related: [{ href: '/lead-management', label: 'Lead management in Render' }, { href: '/resources/lead-follow-up', label: 'Lead follow-up guide' }, { href: '/resources/contact-consent-and-outreach', label: 'Contact consent and outreach' }],
    cta: { title: 'Keep every next step in view.', text: 'See how assigned leads, status updates and private notes work in the Render workspace.', label: 'Explore lead management', href: '/lead-management' },
  },
  {
    path: '/resources/evaluating-lead-programs',
    title: 'Questions to Ask Before Paying for Real Estate Leads | Render',
    description: 'A checklist for loan officers and agents evaluating a paid lead program or ZIP code territory: sources, exclusivity, terms, contact permissions and support.',
    eyebrow: 'Professional guide', category: 'professionals', published, author: team,
    heading: 'Questions to ask before you pay for leads.',
    intro: 'A lead program is a business decision. Clear answers about where leads come from, what you actually receive and how the terms work will tell you more than any headline.',
    answer: 'Before paying, ask where the leads come from, whether they are shared or exclusive, what contact permission comes with each one, and what the price, term and cancellation rules are. Get the answers in writing and be wary of any promised volume or result.',
    heroImage: '/media/report-review.webp', imageAlt: 'A loan officer reading printed reports with a highlighter at a conference table',
    sections: [
      { heading: 'Where do the leads come from?', paragraphs: [
        'Ask how leads are generated and what the person was told when they submitted their information. A homeowner who asked to speak with a lender about refinancing is a different conversation from someone who downloaded a market report. The source tells you how to approach the first contact and what expectations the person has.',
        'Ask whether the same lead is sold or shared with other professionals, and how many. Exclusive and shared leads can both be useful, but you should know which you are paying for.',
      ] },
      { heading: 'What exactly do you receive?', paragraphs: [
        'Territory programs deserve extra care. A ZIP code territory can describe the area you are associated with without guaranteeing any number of leads. Ask whether leads are included with the territory at all, and how they are assigned if they are.',
      ], items: [
        { title: 'Information included', text: 'Which details come with each lead, and how current are they when you receive them?' },
        { title: 'Contact permission', text: 'What has the person agreed to, and through which channels may you contact them?' },
        { title: 'Area and timing', text: 'Which ZIP codes or areas are covered, and for what period?' },
        { title: 'Exclusivity', text: 'Is the area or the lead exclusive to you, and what does that exclusivity actually cover?' },
      ] },
      { heading: 'Understand the terms', paragraphs: [
        'Ask for the full price, the billing period, how renewals work and how to cancel. Ask what happens to leads or territory rights if you pause or end the program. Make sure you understand any minimum commitment before you agree.',
        'Be cautious about promised results. Responsible providers describe what they deliver and how; they do not guarantee closings, income or a fixed volume of qualified buyers.',
      ] },
      { heading: 'Check the compliance basics', paragraphs: [
        'Your obligations do not transfer to a lead provider. Confirm that contact permissions fit the way you plan to follow up, especially for automated calls or texts, and that the program does not involve paying for referrals in a way that RESPA prohibits. When in doubt, ask your compliance team before you sign.',
      ] },
      { heading: 'How Render approaches leads and territories', paragraphs: [
        'In Render, an administrator can allocate a lead to a loan officer, and that loan officer can assign an eligible connected agent. Access to a person’s contact details is controlled separately from the assignment. ZIP code territories record an area and a period of access for an account.',
        'A Render territory does not by itself include leads or route inquiries automatically, and Render does not guarantee lead volume. Any commercial offer, including price, exclusivity and lead rights, should be confirmed in writing before you purchase.',
      ] },
    ],
    faqs: [
      { question: 'Are exclusive leads always better than shared leads?', answer: 'Not necessarily. Exclusive leads cost more and shared leads face competition. What matters is knowing which you are buying, how the lead was generated and whether the price makes sense for how you work.' },
      { question: 'Does a ZIP code territory guarantee leads?', answer: 'Not by itself. A territory describes an area and a period. Ask whether leads are included, how they are sourced and assigned, and get the terms in writing.' },
      { question: 'What contact permission should come with a lead?', answer: 'Ask what the person agreed to and through which channels. Automated calls and texts carry specific consent requirements, so confirm permission before using them.' },
      { question: 'Should I trust a program that guarantees closings?', answer: 'Be cautious. No provider controls whether a person buys, sells or refinances. Look for clear descriptions of what is delivered rather than guaranteed outcomes.' },
      { question: 'Does Render sell leads today?', answer: 'Render’s workspace supports lead allocation, assignment and territory records. Commercial programs, pricing and lead rights are not offered on this website and must be confirmed separately before any purchase.' },
    ],
    sources: [
      { href: 'https://www.consumerfinance.gov/rules-policy/regulations/1024/14/', label: 'CFPB: Regulation X § 1024.14, prohibition against kickbacks and unearned fees' },
      { href: 'https://www.fcc.gov/consumers/guides/stop-unwanted-robocalls-and-texts', label: 'FCC: Stop unwanted robocalls and texts' },
    ],
    related: [{ href: '/territories', label: 'How territories work' }, { href: '/lead-management', label: 'Lead management' }, { href: '/resources/responding-to-new-leads', label: 'Responding to new leads' }],
    cta: { title: 'See how leads move through Render.', text: 'Learn how allocation, assignment and contact permissions fit together.', label: 'Explore lead management', href: '/lead-management' },
  },
  {
    path: '/resources/writing-a-professional-profile',
    title: 'Writing a Professional Profile Partners Trust | Render',
    description: 'How real estate agents, loan officers and service professionals can write a clear, accurate profile that helps the right partners understand their work.',
    eyebrow: 'Professional guide', category: 'professionals', published, author: team,
    heading: 'Write a profile the right partners will want to read.',
    intro: 'Your profile is often the first thing another professional sees. A clear, accurate description of who you serve and how you work does more than a list of superlatives.',
    answer: 'Say plainly who you help, where you work and how you like to communicate, then keep every detail accurate and current. Specific, verifiable information builds more trust than broad claims.',
    heroImage: '/media/headshot-session.webp', imageAlt: 'A photographer taking a professional headshot of a real estate agent',
    sections: [
      { heading: 'Lead with who you serve', paragraphs: [
        'A strong first sentence answers the question another professional is silently asking: would we work well together? Name the clients you focus on, such as first-time buyers, relocations, investors or homeowners exploring a refinance, and the areas you know best.',
        'Avoid generic phrases like “dedicated to excellence.” They are easy to write and hard to believe. A concrete description of your work says more.',
      ] },
      { heading: 'Cover the details partners look for', items: [
        { title: 'Your role and company', text: 'Make it obvious whether you are an agent, a loan officer or a service professional, and where you work.' },
        { title: 'Your service area', text: 'List the cities, neighborhoods or ZIP codes you actually cover.' },
        { title: 'Your specialties', text: 'Describe the clients, property types or loan programs you know well.' },
        { title: 'How you work', text: 'Explain how you communicate and how quickly partners can expect a reply.' },
      ] },
      { heading: 'Keep it accurate', paragraphs: [
        'Only include licenses, designations and figures you can stand behind. If you list a license number, make sure it is correct. Avoid volume or ranking claims unless they are current and verifiable, and follow your brokerage’s or company’s rules for advertising.',
        'Revisit your profile when something changes: a new company, a new service area or a new specialty. Outdated details create confusion at exactly the moment a partner is deciding whether to reach out.',
      ] },
      { heading: 'Your profile in Render', paragraphs: [
        'Render profiles include your name, role, company, primary city, state and ZIP code, a short biography, specialties, services and a description of your service area. Service professionals can choose the categories that describe their work.',
        'You decide whether your listing appears in the member directory. Business phone, website and license details have their own sharing setting, and your sign-in email is never shown to other members.',
      ] },
    ],
    faqs: [
      { question: 'How long should my profile biography be?', answer: 'Long enough to explain who you serve, where you work and how you communicate. A few clear sentences are usually better than several paragraphs.' },
      { question: 'Should I list my sales or loan volume?', answer: 'Only if the figures are accurate, current and allowed by your company’s advertising rules. Specific descriptions of your work often say more than numbers.' },
      { question: 'Who can see my Render profile?', answer: 'Published listings are visible to signed-in members with an approved professional role. You control whether your listing is published.' },
      { question: 'Is my email address shown on my profile?', answer: 'No. Your sign-in email is not returned in the directory. Business phone, website and license details are shared only if you choose to disclose them.' },
    ],
    related: [{ href: '/professional-connections', label: 'Professional connections' }, { href: '/realtor-register', label: 'Getting started as an agent' }, { href: '/lender-register', label: 'Getting started as a lender' }, { href: '/vendor-register', label: 'Getting started as a service professional' }],
    cta: { title: 'Set up a profile that works for you.', text: 'Create your account, add your details and choose when your listing is published.', label: 'Create your account', href: signUp },
  },
  {
    path: '/resources/contact-consent-and-outreach',
    title: 'Contact Consent and Outreach Basics for Professionals | Render',
    description: 'An overview of permission-based outreach for agents and loan officers: consent, communication preferences, automated calls and texts, and record keeping.',
    eyebrow: 'Professional guide', category: 'professionals', published, author: team,
    heading: 'Permission-based outreach, explained simply.',
    intro: 'How you contact someone matters as much as what you say. This overview covers the habits that keep outreach respectful and within the rules.',
    answer: 'Contact people only through channels they agreed to, honor their preferences and opt-outs, and take extra care with automated calls and texts, which carry specific consent requirements. When unsure, check with your compliance team first.',
    heroImage: '/media/phone-contacts.webp', imageAlt: 'Hands holding a phone above a printed contact list on a desk',
    sections: [
      { heading: 'Why consent matters', paragraphs: [
        'People share their contact details for a specific reason. Using those details for something else, or through a channel they did not expect, erodes trust quickly and can break the law. Permission-based outreach protects the person and your reputation.',
        'This guide is a general overview, not legal advice. Rules differ by channel and location, and your organization may have stricter policies.',
      ] },
      { heading: 'Know the channel rules', paragraphs: [
        'In the United States, the Telephone Consumer Protection Act and related FCC rules restrict autodialed and prerecorded calls and texts without the required prior consent. National and internal do-not-call lists also apply to many marketing calls. Email marketing has its own requirements, including a working way to opt out.',
        'A personal, one-to-one reply to someone who asked for help is different from adding them to an automated campaign. Treat those as separate decisions.',
      ], items: [
        { title: 'Personal follow-up', text: 'Respond to the request the person made, through the channel they provided for it.' },
        { title: 'Automated calls and texts', text: 'Confirm the required consent exists before any automated or prerecorded outreach.' },
        { title: 'Opt-outs', text: 'Honor a request to stop promptly and record it so others do not repeat the contact.' },
      ] },
      { heading: 'Keep good records', paragraphs: [
        'Record what the person agreed to, when, and for what purpose. Note preferences such as the best time or channel, and any request to stop. Records make handoffs safer: the next professional can see what is appropriate before reaching out.',
      ] },
      { heading: 'Sharing a person’s details', paragraphs: [
        'Before you pass someone’s contact information to another professional, make sure you have permission to share it. A business relationship with a partner, including a professional connection, does not by itself allow you to share a client’s details.',
        'In Render, access to a lead’s contact details is controlled separately from lead assignment and from professional connections. Assigning a lead never starts automated outreach on its own.',
      ] },
      { heading: 'Your own contacts and invitations', paragraphs: [
        'Render lets members keep a private contact list, added manually, through a supported device contact picker or by CSV import, and prepare invitation links to share personally. Render does not email or text those invitations for you; you choose how and whether to send each link, and you can revoke a prepared link.',
      ] },
    ],
    faqs: [
      { question: 'Can I text a lead who filled out a form?', answer: 'A personal reply to their request may be appropriate, but automated or marketing texts require the consent the law and your policies demand. Check what the person agreed to before texting.' },
      { question: 'Does a professional connection let me share client details?', answer: 'No. Sharing a person’s contact details needs appropriate permission, regardless of your relationship with the other professional.' },
      { question: 'Does Render send invitations or messages for me?', answer: 'No. Render prepares invitation links that you share yourself. It does not email or text your contacts.' },
      { question: 'What should I do when someone asks me to stop contacting them?', answer: 'Stop promptly, record the request where others can see it, and make sure any automated outreach for that person ends too.' },
      { question: 'Is this guide legal advice?', answer: 'No. It is a general overview. Rules vary by channel and location, so confirm specific questions with your compliance team or counsel.' },
    ],
    sources: [
      { href: 'https://www.fcc.gov/consumers/guides/stop-unwanted-robocalls-and-texts', label: 'FCC: Stop unwanted robocalls and texts' },
    ],
    related: [{ href: '/resources/responding-to-new-leads', label: 'Responding to new leads' }, { href: '/lead-management', label: 'Lead management' }, { href: '/resources/lead-follow-up', label: 'Lead follow-up guide' }],
    cta: { title: 'Work leads with clear permissions.', text: 'See how Render keeps lead assignment and contact access separate.', label: 'Explore lead management', href: '/lead-management' },
  },
  {
    path: '/resources/working-with-service-professionals',
    title: 'Finding Trusted Service Professionals for Clients | Render',
    description: 'How agents and loan officers can find and work with inspectors, title companies, movers and other service professionals their clients rely on.',
    eyebrow: 'Professional guide', category: 'professionals', published, author: team,
    heading: 'Build a bench of service professionals your clients can rely on.',
    intro: 'Inspectors, title and escrow teams, insurance agents and movers all shape how a transaction feels. Knowing who to suggest, and how to suggest them fairly, is part of the job.',
    answer: 'Get to know a few service professionals in each category who work your area, understand how they communicate and schedule, and always let clients make their own choice. Never accept anything of value for a referral.',
    heroImage: '/media/inspector-roofline.webp', imageAlt: 'A home inspector pointing out a gutter to a real estate agent in a driveway',
    sections: [
      { heading: 'Know the categories that matter', paragraphs: [
        'Most transactions touch the same handful of services: home inspection, appraisal, title and escrow, insurance, moving, and often repairs or cleaning before a sale. Clients frequently ask for suggestions at stressful moments, so it helps to know a few dependable names in each category before you need them.',
      ] },
      { heading: 'What to learn about a service professional', items: [
        { title: 'Coverage', text: 'Which areas they serve and how far ahead they usually schedule.' },
        { title: 'Communication', text: 'How they share results or updates, and how quickly they respond.' },
        { title: 'Credentials', text: 'Licenses or certifications their trade requires in your state.' },
        { title: 'Fit', text: 'The property types and situations they handle well.' },
      ] },
      { heading: 'Suggest, don’t steer', paragraphs: [
        'Offer more than one option when you can, explain why you suggest each, and make clear that the choice belongs to your client. Some services carry specific rules about how they can be recommended, and RESPA prohibits giving or accepting things of value for referrals of settlement services.',
      ] },
      { heading: 'Using Render’s vendor directory', paragraphs: [
        'Approved members can browse Render’s vendor directory by category, name or company and location. Service professionals choose the categories that describe their work and decide whether their listing is published.',
        'A listing in Render is not an endorsement or a verified credential. Confirm licenses and fit for each client’s situation.',
      ] },
    ],
    faqs: [
      { question: 'How many service professionals should I suggest?', answer: 'Where possible, offer more than one option and explain the differences, so your client can make an informed choice.' },
      { question: 'Can I accept a gift for referring a service provider?', answer: 'Generally no. RESPA prohibits giving or accepting things of value for referrals of settlement service business on federally related mortgage loans. Check with your compliance team.' },
      { question: 'Who can browse Render’s vendor directory?', answer: 'Signed-in members with an approved professional role. Service professionals choose whether their listing is published.' },
      { question: 'Does Render verify vendor licenses?', answer: 'No verification is implied by a listing. Confirm licenses and credentials directly before suggesting a provider.' },
    ],
    sources: [
      { href: 'https://www.consumerfinance.gov/rules-policy/regulations/1024/14/', label: 'CFPB: Regulation X § 1024.14, prohibition against kickbacks and unearned fees' },
    ],
    related: [{ href: '/vendor-register', label: 'Getting started as a service professional' }, { href: '/professional-connections', label: 'Professional connections' }, { href: '/resources/building-an-agent-referral-network', label: 'Building an agent network' }],
    cta: { title: 'Find the professionals your clients need.', text: 'Create your account to browse the member and vendor directories.', label: 'Create your account', href: signUp },
  },
  {
    path: '/resources/mortgage-preapproval-basics',
    title: 'Mortgage Prequalification and Preapproval Explained | Render',
    description: 'What prequalification and preapproval letters mean, what lenders usually ask for, and how a letter helps when you are ready to make an offer on a home.',
    eyebrow: 'Homeowner guide', category: 'homeowners', published, author: team,
    heading: 'Prequalification and preapproval, explained.',
    intro: 'Before you make an offer, a lender can give you a sense of how much they may be willing to lend. Here is what those letters mean and how to prepare.',
    answer: 'Prequalification and preapproval letters both describe how much a lender may be willing to lend, based on certain assumptions, but neither is a guaranteed loan offer. Lenders use the terms differently, so ask what information each letter is based on.',
    heroImage: '/media/house-detail.webp', imageAlt: 'House keys resting on a sunlit wooden table',
    sections: [
      { heading: 'What the letters mean', paragraphs: [
        'According to the Consumer Financial Protection Bureau, prequalification and preapproval letters both specify how much a lender is willing to lend, up to a certain amount and based on certain assumptions. Neither is a guaranteed loan offer.',
        'Lenders use the words differently. Some issue a prequalification based on information you report and a preapproval only after verifying it. Rather than focusing on the label, ask the lender what information they reviewed and what conditions apply.',
      ] },
      { heading: 'What a lender may ask for', paragraphs: [
        'Requirements vary, but lenders commonly ask about your income, employment, assets, debts and credit, and may ask for documents to verify them. Having recent pay records, account statements and tax information organized can make the conversation smoother.',
        'Only share sensitive financial information through the lender’s secure application process, not through a general website inquiry.',
      ], items: [
        { title: 'Income and employment', text: 'How you are paid and how stable that income is.' },
        { title: 'Assets', text: 'Funds available for a down payment and closing costs.' },
        { title: 'Debts and credit', text: 'Existing obligations and your credit history.' },
      ] },
      { heading: 'Why it helps when you make an offer', paragraphs: [
        'A letter from a lender can give a seller confidence that you are likely to be able to obtain financing. It also helps you focus your search on homes that fit the amount you are comfortable borrowing, which may be less than the maximum a lender suggests.',
      ] },
      { heading: 'After you apply', paragraphs: [
        'When you formally apply for a mortgage, the lender must provide a Loan Estimate within three business days. The Loan Estimate shows the estimated interest rate, monthly payment and closing costs, so you can compare offers from different lenders side by side.',
      ] },
    ],
    faqs: [
      { question: 'Is a preapproval a guaranteed loan?', answer: 'No. Prequalification and preapproval letters are not guaranteed loan offers. Final approval depends on the full application, the property and verification.' },
      { question: 'What is the difference between prequalification and preapproval?', answer: 'It depends on the lender. Some use prequalification for unverified information and preapproval after verification. Ask each lender what their letter is based on.' },
      { question: 'Should I borrow the maximum amount I am preapproved for?', answer: 'Not necessarily. Consider the monthly payment, other costs of owning a home and your wider budget, and choose an amount you are comfortable with.' },
      { question: 'What is a Loan Estimate?', answer: 'A form a lender must provide within three business days of receiving your mortgage application. It shows estimated rate, payment and closing costs, which helps you compare lenders.' },
      { question: 'Can I share financial details through a Render inquiry?', answer: 'No. Public inquiry forms should never include account numbers or sensitive financial details, and online inquiries are not open yet in this preview.' },
    ],
    sources: [
      { href: 'https://www.consumerfinance.gov/ask-cfpb/whats-the-difference-between-a-prequalification-letter-and-a-preapproval-letter-en-127/', label: 'CFPB: Prequalification and preapproval letters' },
      { href: 'https://www.consumerfinance.gov/ask-cfpb/what-is-a-loan-estimate-en-1995/', label: 'CFPB: What is a Loan Estimate?' },
    ],
    related: [{ href: '/buy-property', label: 'Buying a home' }, { href: '/resources/preparing-to-buy-a-home', label: 'Preparing to buy a home' }, { href: '/resources/understanding-refinancing', label: 'Questions about refinancing' }],
    cta: { title: 'Plan your purchase with confidence.', text: 'Read what to prepare before you start looking for a home.', label: 'Buying a home', href: '/buy-property' },
  },
  {
    path: '/resources/preparing-to-buy-a-home',
    title: 'Preparing to Buy a Home: A Step-by-Step Checklist | Render',
    description: 'A plain-language checklist for home buyers: set your budget, talk with a lender, choose a real estate agent and understand the costs before you make an offer.',
    eyebrow: 'Homeowner guide', category: 'homeowners', published, author: team,
    heading: 'Preparing to buy a home, one step at a time.',
    intro: 'Buying a home is easier when you know what comes next. This checklist walks through the decisions to make before you start touring.',
    answer: 'Decide what you can comfortably afford, talk with a lender about financing, and choose a real estate agent who knows the areas you want. Understanding the full costs early helps you make confident offers.',
    heroImage: '/media/home-exterior.webp', imageAlt: 'A contemporary home with warm lighting at dusk',
    sections: [
      { heading: 'A simple order of operations', sequence: true, items: [
        { title: 'Set a comfortable budget', text: 'Look at your monthly budget, savings and the costs of owning a home, not only the price.' },
        { title: 'Talk with a lender', text: 'Learn about loan options and ask for a prequalification or preapproval letter.' },
        { title: 'Choose an agent', text: 'Find a real estate professional who knows the neighborhoods and price range you want.' },
        { title: 'Tour and compare', text: 'Visit homes, compare them against your priorities and ask questions early.' },
      ] },
      { heading: 'Think beyond the purchase price', paragraphs: [
        'Owning a home includes property taxes, homeowners insurance, maintenance and sometimes association fees. Closing costs are due when you buy. Asking about these early prevents surprises and helps you choose a price range you can sustain.',
        'The Consumer Financial Protection Bureau’s Buying a House tools walk through these costs and the steps of the process in more detail.',
      ] },
      { heading: 'Choosing your professionals', paragraphs: [
        'Interview more than one agent and lender if you can. Ask how they communicate, how often you will hear from them and what they need from you. A good fit is someone who explains clearly and responds when it matters.',
        'You choose your own agent and lender. A recommendation from one professional is a suggestion, not a requirement.',
      ] },
      { heading: 'When you find the right home', paragraphs: [
        'Your agent can help you decide on an offer and any conditions, such as an inspection. Once you apply for a mortgage, compare Loan Estimates from lenders, and review your Closing Disclosure carefully before closing.',
      ] },
    ],
    faqs: [
      { question: 'Should I talk to a lender or an agent first?', answer: 'Many buyers speak with a lender first to understand their budget, then choose an agent. Either order works if you understand your finances before making an offer.' },
      { question: 'What costs should I expect besides the down payment?', answer: 'Closing costs, property taxes, homeowners insurance, maintenance and sometimes association fees. Ask your lender and agent for estimates.' },
      { question: 'Do I have to use the lender my agent suggests?', answer: 'No. You choose your own lender and agent. Compare options and pick the professionals that fit you best.' },
      { question: 'Can I start an inquiry on Render?', answer: 'Online inquiries are not open yet in this preview. You can read our buying guide and the questions to bring to a professional.' },
    ],
    sources: [
      { href: 'https://www.consumerfinance.gov/owning-a-home/', label: 'CFPB: Buying a House tools and resources' },
      { href: 'https://www.consumerfinance.gov/owning-a-home/closing-disclosure/', label: 'CFPB: Understanding the Closing Disclosure' },
    ],
    related: [{ href: '/buy-property', label: 'Buying a home' }, { href: '/resources/mortgage-preapproval-basics', label: 'Prequalification and preapproval' }, { href: '/resources/preparing-to-sell-a-home', label: 'Preparing to sell a home' }],
    cta: { title: 'Ready to plan your search?', text: 'See what to prepare and the questions worth asking before you buy.', label: 'Buying a home', href: '/buy-property' },
  },
  {
    path: '/resources/preparing-to-sell-a-home',
    title: 'Preparing to Sell Your Home: What to Plan First | Render',
    description: 'How to plan a home sale: set your timeline, choose a listing agent, prepare the property and understand the costs and steps before you list.',
    eyebrow: 'Homeowner guide', category: 'homeowners', published, author: team,
    heading: 'Preparing to sell your home.',
    intro: 'A good sale starts well before the listing goes live. Planning your timeline, your agent and your property helps you make calmer decisions.',
    answer: 'Decide on your timeline and next move, interview listing agents about their approach and costs, and prepare the property for buyers. Understanding the costs of selling early helps you plan with confidence.',
    heroImage: '/media/neighborhood.webp', imageAlt: 'A tree-lined residential street',
    sections: [
      { heading: 'Start with your timeline', paragraphs: [
        'When do you need to move, and how flexible are you? If you are also buying, think about how the two transactions fit together, and talk with a lender early about financing your next home.',
      ] },
      { heading: 'Choosing a listing agent', paragraphs: [
        'Interview more than one agent. Ask each to explain how they would price and market your home, and get the terms of any listing agreement in writing.',
      ], items: [
        { title: 'Market knowledge', text: 'How they read your neighborhood and recent comparable sales.' },
        { title: 'Marketing plan', text: 'How they will present and promote your home.' },
        { title: 'Communication', text: 'How often you will hear from them and through which channel.' },
        { title: 'Costs and terms', text: 'Their compensation, the listing term and what services are included.' },
      ] },
      { heading: 'Preparing the property', paragraphs: [
        'Simple steps such as decluttering, cleaning and handling small repairs help buyers see the home clearly. Your agent can suggest which improvements are worth doing before listing and which are not.',
        'Gather documents such as warranties, recent improvements and association information so you can answer buyer questions quickly.',
      ] },
      { heading: 'Understanding the costs', paragraphs: [
        'Selling usually involves agent compensation, closing costs, possible repairs after an inspection and moving expenses. Ask your agent for an estimate of what you would net at different sale prices.',
      ] },
    ],
    faqs: [
      { question: 'How do I choose the right listing agent?', answer: 'Interview more than one. Compare their market knowledge, marketing plan, communication style and the costs and terms of their listing agreement.' },
      { question: 'Should I make repairs before selling?', answer: 'Some repairs help and some do not pay off. Ask your agent which improvements make sense for your home and market.' },
      { question: 'What costs come with selling a home?', answer: 'Commonly agent compensation, closing costs, repairs negotiated after inspection and moving costs. Ask for an estimate of your net proceeds.' },
      { question: 'Does an inquiry guarantee a sale price?', answer: 'No. Sale outcomes depend on the property, the market and many other factors.' },
    ],
    related: [{ href: '/sell-property', label: 'Selling a home' }, { href: '/resources/preparing-to-buy-a-home', label: 'Preparing to buy a home' }, { href: '/resources', label: 'All resources' }],
    cta: { title: 'Plan your next move.', text: 'Read what to consider and the questions to ask before you sell.', label: 'Selling a home', href: '/sell-property' },
  },
  {
    path: '/resources/using-render-on-your-phone',
    title: 'Using Render on Your Phone: Home Screen and Notifications',
    description: 'How to add Render to your iPhone or Android Home Screen, turn notifications on or off for each device, and keep working from anywhere.',
    eyebrow: 'Using Render', category: 'render', published, author: team,
    heading: 'Using Render on your phone.',
    intro: 'Render runs in your phone’s browser and can be added to your Home Screen so it opens like an app. Here is how to set it up.',
    answer: 'Open Render in Safari on iPhone or Chrome on Android, then add it to your Home Screen. After signing in, you can turn notifications on or off for each device on supported phones and browsers.',
    heroImage: '/media/sidewalk-map.webp', imageAlt: 'A professional checking a map on his phone on a residential sidewalk',
    sections: [
      { heading: 'Add Render to your Home Screen', paragraphs: [
        'There is nothing to download from an app store. Native iOS and Android apps are not available yet; instead, Render can be added to your Home Screen from the browser and opens full screen.',
      ], items: [
        { title: 'iPhone and iPad', text: 'Open Render in Safari, tap the Share button, then choose Add to Home Screen.' },
        { title: 'Android', text: 'Open Render in Chrome, tap the menu button, then choose Install app or Add to Home screen.' },
      ] },
      { heading: 'Notifications on each device', paragraphs: [
        'After you sign in, open Notifications in your workspace to turn device notifications on or off for the phone or computer you are using. The setting applies to that device, so you can enable it on your phone and leave it off on a shared computer.',
        'Device notifications work on supported browsers and devices. On iPhone, they require Render to be added to your Home Screen first. If you have blocked notifications in your device settings, you will need to allow them there before turning them on in Render.',
      ] },
      { heading: 'What you can do on the go', paragraphs: [
        'The phone layout keeps your main destinations in a bar at the bottom of the screen, with everything else under More. Search by city, state or ZIP code, respond to connection requests, reply to messages and check the leads available to you.',
      ] },
    ],
    faqs: [
      { question: 'Is there a Render app in the App Store or Google Play?', answer: 'Not yet. Render runs in your browser and can be added to your Home Screen so it opens like an app.' },
      { question: 'Can I choose which kinds of notifications I receive?', answer: 'Not at the moment. You can turn device notifications on or off for each device. Choosing individual notification types is not currently available.' },
      { question: 'Why can’t I turn on notifications on my iPhone?', answer: 'On iPhone, add Render to your Home Screen first and open it from there. Also check that notifications are allowed for Render in your device settings.' },
      { question: 'Does turning off notifications on one device affect my others?', answer: 'No. The setting applies to the device you change it on.' },
    ],
    sources: [
      { href: 'https://support.apple.com/guide/iphone/bookmark-favorite-webpages-iph42ab2f3a7/ios', label: 'Apple Support: Add a website icon to your Home Screen' },
    ],
    related: [{ href: '/how-it-works', label: 'How Render works' }, { href: '/professional-connections', label: 'Professional connections' }, { href: '/resources', label: 'All resources' }],
    cta: { title: 'Take Render with you.', text: 'Create your account, then add Render to your Home Screen.', label: 'Create your account', href: signUp },
  },
]
