import type { Domain, Project } from './types';
// Every record below is FICTIONAL demo data. No real team, event, award or repository is described.
type Row = [string, string, string, string, string]; // title | problem | audience | features (;) | tech (;)
const EVENTS: Record<Domain, string> = {
  Healthcare: 'DEMO HealthHack', Agriculture: 'DEMO AgriSprint', Education: 'DEMO LearnJam',
  Sustainability: 'DEMO GreenBuild', AI: 'DEMO AI Forge', 'Smart Cities': 'DEMO CityStack', Other: 'DEMO Open Innovation',
};
const DATA: Record<Domain, Row[]> = {
  Healthcare: [
    ['MediMind Reminder', 'Elderly patients forget medication doses and family members cannot tell whether medicine was taken', 'elderly patients and family caregivers', 'Medication schedule reminders;Caregiver missed-dose alerts;Pill photo confirmation;Refill tracking', 'React Native;Firebase;Node.js'],
    ['TriageLite', 'Rural clinics have long queues and urgent patients are not seen first', 'rural clinic nurses', 'Symptom intake form;Urgency scoring;Queue dashboard;Offline data entry', 'React;Python;SQLite'],
    ['DermaScan Check', 'People delay seeing a doctor about skin changes because access to dermatologists is limited', 'adults in small towns', 'Skin photo analysis;Risk level guidance;Nearby dermatologist finder;Progress photo timeline', 'Flutter;TensorFlow Lite;Firebase'],
    ['BloodLink', 'Finding compatible blood donors during emergencies takes hours of phone calls', 'hospitals and voluntary blood donors', 'Donor registry with blood group;Location-based donor alerts;Hospital request board;Donation eligibility tracking', 'React;Node.js;PostgreSQL'],
    ['MindMate Journal', 'Students experience stress and anxiety but hesitate to ask for counselling', 'college students', 'Daily mood journal;Guided breathing exercises;Anonymous counsellor booking;Weekly mood trends', 'React Native;Gemini API;Firebase'],
    ['VaxTrack Child', 'Parents lose paper vaccination cards and miss childhood immunisation dates', 'parents and community health workers', 'Digital vaccination record;Due-date SMS reminders;Health worker follow-up list;QR code record sharing', 'Django;PostgreSQL;Twilio'],
    ['FallGuard', 'Older adults living alone may not get help quickly after a fall', 'seniors living alone and their relatives', 'Phone sensor fall detection;Automatic emergency call;Location sharing;False alarm cancel button', 'Kotlin;Firebase'],
    ['ReportReader', 'Patients cannot understand medical lab reports and worry about unfamiliar terms', 'patients receiving lab results', 'Lab report upload and OCR;Plain-language explanation;Regional language translation;Questions to ask your doctor', 'Next.js;Gemini API;Tesseract'],
  ],
  Agriculture: [
    ['LeafDoctor', 'Farmers lose crops because plant diseases are identified too late', 'small farmers', 'Leaf image disease detection;Treatment recommendations;Offline model on phone;Disease history by field', 'Flutter;TensorFlow Lite;Python'],
    ['AquaSense Farm', 'Fields are over-irrigated or under-irrigated because farmers water on fixed schedules', 'farmers with drip irrigation', 'Soil moisture sensors;Weather-based irrigation schedule;Automatic pump control;Water usage report', 'Arduino;MQTT;Node.js;React'],
    ['MandiPrice', 'Farmers sell at low prices because they cannot compare market rates', 'vegetable growers', 'Daily market price comparison;Price trend charts;SMS price alerts;Transport cost calculator', 'React;Node.js;MongoDB'],
    ['CoopRent', 'Smallholders cannot afford tractors and harvesters that sit idle elsewhere', 'smallholder farmers and equipment owners', 'Equipment rental listings;Booking calendar;Distance-based search;Owner ratings', 'React Native;Firebase'],
    ['KisanVoice', 'Farmers with limited literacy cannot use text-based advisory services', 'farmers who prefer speaking their regional language', 'Voice question answering;Regional language support;Weather warnings;Government scheme information', 'Gemini API;Twilio;Python'],
    ['ColdChain Watch', 'Produce spoils during transport when temperature rises unnoticed', 'produce transporters and buyers', 'Temperature and humidity logging;Spoilage risk alerts;GPS shipment tracking;Delivery quality certificate', 'ESP32;MQTT;PostgreSQL;React'],
    ['YieldCast', 'Farmers plan inputs without knowing the likely harvest', 'farm cooperatives', 'Satellite vegetation index maps;Yield prediction;Field boundary drawing;Seasonal comparison', 'Python;Google Earth Engine;React'],
    ['HerdCare', 'Illness in dairy cattle is noticed only after milk yield drops', 'dairy farmers', 'Milk yield logging;Early illness alerts;Vaccination calendar;Veterinarian contact', 'React Native;Node.js;SQLite'],
  ],
  Education: [
    ['StudyPlan AI', 'Students struggle to organise revision before exams and study the wrong topics', 'high school students', 'Personalised study timetable;Weak topic detection from quizzes;Spaced repetition reminders;Progress dashboard', 'React;Gemini API;Firebase'],
    ['SignBridge Class', 'Deaf students miss spoken explanations in mainstream classrooms', 'deaf students and teachers', 'Live speech captions;Sign video glossary;Lecture transcript notes;Vocabulary bookmarks', 'React;WebRTC;Python'],
    ['DoubtBoard', 'Students are afraid to ask questions in large lectures', 'university students and lecturers', 'Anonymous question posting;Peer upvoting;Lecturer live dashboard;Duplicate question grouping', 'Next.js;Socket.io;PostgreSQL'],
    ['ReadAloud Buddy', 'Young children fall behind in reading without one-to-one practice', 'primary school children', 'Speech recognition reading practice;Pronunciation feedback;Story library;Parent progress report', 'Flutter;Google Speech;Firebase'],
    ['GradeAssist', 'Teachers spend evenings marking short written answers', 'school teachers', 'Rubric-based answer scoring;Teacher review and override;Class misconception summary;Bulk upload', 'Python;Gemini API;React'],
    ['SkillSwap Campus', 'Students with useful skills cannot find peers who want to learn them', 'college students', 'Skill profile matching;Session scheduling;Credit points for teaching;Ratings', 'React;Node.js;MongoDB'],
    ['LabSim', 'Schools without laboratories cannot run science experiments', 'rural science students', 'Virtual chemistry experiments;Safety instructions;Offline mode;Lab report generator', 'Unity;C#'],
    ['AttendEase', 'Manual roll calls waste class time and allow proxy attendance', 'colleges and lecturers', 'Rotating QR code attendance;Location check;Attendance analytics;Low-attendance notification', 'React Native;Node.js;PostgreSQL'],
  ],
  Sustainability: [
    ['SortSmart', 'Household waste is mixed because people do not know which bin to use', 'apartment residents', 'Camera waste classification;Bin guidance;Recycling points;Collection schedule reminders', 'Flutter;TensorFlow;Firebase'],
    ['FoodRescue Link', 'Restaurants throw away surplus food while shelters go short', 'restaurants, NGOs and volunteers', 'Surplus food listing;Volunteer pickup matching;Freshness countdown;Meals saved dashboard', 'React;Node.js;PostgreSQL'],
    ['CarbonTrail', 'People cannot see the carbon impact of daily choices', 'urban commuters', 'Carbon footprint tracker;Travel mode detection;Reduction challenges;Community leaderboard', 'React Native;Firebase'],
    ['WattWise', 'Households receive electricity bills without knowing which appliances consume most', 'home owners', 'Smart meter energy monitoring;Appliance usage breakdown;Peak-hour alerts;Savings suggestions', 'ESP32;Python;InfluxDB;React'],
    ['ReUse Circle', 'Usable furniture and electronics are discarded because giving them away is inconvenient', 'neighbourhood residents', 'Item donation listings;Chat with collectors;Pickup scheduling;Repair shop directory', 'Vue;Supabase'],
    ['RiverWatch', 'Water pollution in local rivers goes unreported until fish die', 'citizens and pollution control officers', 'Geotagged pollution reports;Water quality sensor readings;Hotspot map;Authority escalation', 'React;Leaflet;PostgreSQL;Arduino'],
    ['SolarScout', 'Building owners do not know whether rooftop solar is worthwhile', 'small building owners', 'Roof area estimate from maps;Solar output prediction;Payback calculator;Installer directory', 'Next.js;Python;Google Maps'],
    ['PlasticCredit', 'Informal waste collectors earn little and their recycling is not recorded', 'informal waste workers and recyclers', 'Weight-based collection logging;Digital payment record;Recycler verification;Monthly earnings summary', 'React Native;Node.js;MongoDB'],
  ],
  AI: [
    ['DocuChat Desk', 'Staff waste time searching long policy documents for answers', 'office employees', 'Document upload;Question answering with citations;Access control by department;Answer feedback', 'Python;Gemini API;PostgreSQL;pgvector'],
    ['MeetingDigest', 'Action items from meetings are forgotten', 'remote teams', 'Audio transcription;Summary generation;Action item assignment;Calendar export', 'Next.js;Whisper;Gemini API'],
    ['ScamShield', 'People fall for fraudulent messages and fake payment requests', 'first-time smartphone users and elderly people', 'Suspicious message classification;Explanation of warning signs;Regional language support;Family alert', 'Kotlin;Python;TensorFlow'],
    ['ResumeFit', 'Job seekers do not know why applications are rejected', 'fresh graduates', 'Resume and job description matching;Skill gap list;Rewrite suggestions;Interview question practice', 'React;Gemini API;Node.js'],
    ['AltText Pilot', 'Images on websites lack descriptions for blind visitors', 'web publishers and screen reader users', 'Automatic image descriptions;Editor review queue;Browser extension;Accessibility score', 'TypeScript;Gemini API;Chrome Extensions'],
    ['CodeMentor Lens', 'Beginner programmers cannot understand compiler errors', 'programming students', 'Error explanation;Hint ladder without full answers;Code style feedback;Practice problem generator', 'React;Python;Gemini API'],
    ['SupportRouter', 'Customer complaints reach the wrong team and wait for days', 'small support teams', 'Ticket intent classification;Priority prediction;Suggested replies;Human review queue', 'Python;FastAPI;PostgreSQL'],
    ['DeepCheck Media', 'Manipulated images spread before anyone verifies them', 'journalists and fact checkers', 'Reverse image search;Metadata inspection;Manipulation likelihood with evidence;Shareable verification report', 'Python;PyTorch;React'],
  ],
  'Smart Cities': [
    ['PotholePatrol', 'Road damage stays unrepaired because complaints are scattered and unverified', 'commuters and municipal engineers', 'Geotagged photo reports;Automatic pothole detection;Repair status tracking;Ward priority map', 'Flutter;Python;PostGIS'],
    ['ParkPulse', 'Drivers circle streets looking for parking and add to congestion', 'city drivers', 'Real-time parking availability;Camera occupancy detection;Slot reservation;Digital payment', 'React Native;OpenCV;Node.js'],
    ['SignalSync', 'Ambulances lose time at red lights', 'ambulance drivers and traffic police', 'Ambulance GPS tracking;Green corridor signal priority;Traffic police alerts;Route optimisation', 'Python;MQTT;Google Maps'],
    ['BinLevel', 'Garbage trucks follow fixed routes while some public bins overflow', 'municipal sanitation teams', 'Ultrasonic bin fill sensors;Optimised collection routes;Overflow alerts;Crew dashboard', 'Arduino;LoRa;React;Node.js'],
    ['SafeWalk', 'People feel unsafe walking at night on poorly lit streets', 'night-time pedestrians', 'Safety-scored routes;Streetlight fault reports;Live location sharing;Emergency button', 'React Native;Mapbox;Firebase'],
    ['BusBeacon', 'Passengers do not know when the next bus will arrive', 'public transport riders', 'Live bus tracking;Arrival time prediction;Crowding estimate;SMS enquiry', 'Android;Node.js;PostgreSQL'],
    ['FloodEye', 'Residents get no warning before streets flood during heavy rain', 'residents of low-lying wards', 'Water level sensors;Rainfall-based flood prediction;SMS warnings;Evacuation shelter map', 'ESP32;Python;React'],
    ['CivicDesk', 'Citizens cannot tell which department handles their complaint or its status', 'city residents and ward officers', 'Complaint intake chatbot;Automatic department routing;Status timeline;Escalation on delay', 'Next.js;Gemini API;PostgreSQL'],
  ],
  Other: [],
};
const ACHIEVEMENTS = ['DEMO Winner', 'DEMO Runner-up', 'DEMO Finalist', 'DEMO Participant'];
export const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'project';

export const SEED: Project[] = (Object.keys(DATA) as Domain[]).flatMap((domain) =>
  DATA[domain].map(([title, problem, audience, f, t], i) => {
    const slug = `demo-${slugify(title)}`;
    const features = f.split(';');
    return {
      id: slug, slug, title, problem: `${problem}.`, audience, features, tech: t.split(';'), domain,
      description: `${title} is designed for ${audience}. It offers ${features.map((x) => x[0].toLowerCase() + x.slice(1)).join(', ')}.`,
      event: EVENTS[domain], year: 2022 + ((i * 3 + domain.length) % 5), achievement: ACHIEVEMENTS[i % 4],
      team: `DEMO Team ${String.fromCharCode(65 + i)}-${domain.slice(0, 3).toUpperCase()}`,
      githubUrl: `https://example.com/demo-repo/${slug}`, sourceUrl: `https://example.org/demo-source/${slug}`, isDemo: true,
    };
  }));
