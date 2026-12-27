// Demo event locations are illustrative; imported records use approximate state-capital anchors.
export const EVENT_SITES: Record<string, { city: string; lat: number; lon: number }> = {
  'DEMO AgriSprint': { city: 'Pune, India', lat: 18.52, lon: 73.85 },
  'DEMO HealthHack': { city: 'Bengaluru, India', lat: 12.97, lon: 77.59 },
  'DEMO LearnJam': { city: 'London, United Kingdom', lat: 51.5, lon: -0.12 },
  'DEMO GreenBuild': { city: 'Zurich, Switzerland', lat: 47.37, lon: 8.54 },
  'DEMO AI Forge': { city: 'San Francisco, USA', lat: 37.77, lon: -122.41 },
  'DEMO CityStack': { city: 'Singapore', lat: 1.28, lon: 103.85 },
};

export const STATE_SITES: Record<string, { city: string; lat: number; lon: number }> = {
  'Andhra Pradesh': { city: 'Amaravati', lat: 16.51, lon: 80.64 },
  Assam: { city: 'Dispur', lat: 26.14, lon: 91.79 },
  Bihar: { city: 'Patna', lat: 25.61, lon: 85.14 },
  Chhattisgarh: { city: 'Raipur', lat: 21.25, lon: 81.63 },
  'Delhi (UT)': { city: 'New Delhi', lat: 28.61, lon: 77.21 },
  Goa: { city: 'Panaji', lat: 15.49, lon: 73.83 },
  Gujarat: { city: 'Gandhinagar', lat: 23.22, lon: 72.64 },
  Haryana: { city: 'Chandigarh', lat: 30.73, lon: 76.78 },
  'Himachal Pradesh': { city: 'Shimla', lat: 31.10, lon: 77.17 },
  Jharkhand: { city: 'Ranchi', lat: 23.34, lon: 85.31 },
  Karnataka: { city: 'Bengaluru', lat: 12.97, lon: 77.59 },
  Kerala: { city: 'Thiruvananthapuram', lat: 8.52, lon: 76.94 },
  'Madhya Pradesh': { city: 'Bhopal', lat: 23.26, lon: 77.41 },
  Maharashtra: { city: 'Mumbai', lat: 19.08, lon: 72.88 },
  Nagaland: { city: 'Kohima', lat: 25.67, lon: 94.11 },
  Odisha: { city: 'Bhubaneswar', lat: 20.30, lon: 85.82 },
  Punjab: { city: 'Chandigarh', lat: 30.73, lon: 76.78 },
  Rajasthan: { city: 'Jaipur', lat: 26.91, lon: 75.79 },
  'Tamil Nadu': { city: 'Chennai', lat: 13.08, lon: 80.27 },
  Telangana: { city: 'Hyderabad', lat: 17.38, lon: 78.48 },
  'Uttar Pradesh': { city: 'Lucknow', lat: 26.85, lon: 80.95 },
  Uttarakhand: { city: 'Dehradun', lat: 30.32, lon: 78.03 },
  'West Bengal': { city: 'Kolkata', lat: 22.57, lon: 88.36 },
};

export function siteForProject(project: { event: string; city?: string | null; state?: string | null }) {
  const state = project.state || '';
  if (state && STATE_SITES[state]) {
    const base = STATE_SITES[state];
    const city = project.city && !/^not found$/i.test(project.city) ? project.city : base.city;
    return { city, state, lat: base.lat, lon: base.lon, approximate: true };
  }
  const event = EVENT_SITES[project.event];
  return event ? { ...event, state: '', approximate: true } : null;
}
