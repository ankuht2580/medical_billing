export const pharmacies = [
  {
    id: 'gomti-care',
    name: 'Gomti Care Hospital Pharmacy',
    type: 'Hospital-attached',
    license: 'DEMO-UP-LKO-20/21-001',
    address: '12 River View Road, Gomti Nagar, Lucknow, Uttar Pradesh 226010',
    pharmacist: 'Anjali Verma',
    registration: 'DEMO-UPPC-04218',
    updated: '2026-12-21',
    medicines: [
      { id: 'gc1', brand: 'Feverwell', generic: 'Paracetamol', strength: '500 mg', manufacturer: 'Riverbend Pharma (demo)', pack: 'Strip of 10 tablets', quantity: 124, ptr: 8.40, ptc: 12.00 },
      { id: 'gc2', brand: 'Glucomet', generic: 'Metformin hydrochloride', strength: '500 mg', manufacturer: 'Northfield Labs (demo)', pack: 'Strip of 10 tablets', quantity: 58, ptr: 14.75, ptc: 21.50 },
      { id: 'gc3', brand: 'Pressurel', generic: 'Amlodipine', strength: '5 mg', manufacturer: 'Riverbend Pharma (demo)', pack: 'Strip of 10 tablets', quantity: 42, ptr: 12.50, ptc: 18.00 },
      { id: 'gc4', brand: 'Allerest', generic: 'Cetirizine hydrochloride', strength: '10 mg', manufacturer: 'Meridian Remedies (demo)', pack: 'Strip of 10 tablets', quantity: 7, ptr: 10.25, ptc: 15.00 },
      { id: 'gc5', brand: 'Hydra Go', generic: 'Oral rehydration salts', strength: '20.5 g', manufacturer: 'Northfield Labs (demo)', pack: '1 sachet', quantity: 83, ptr: 11.00, ptc: 17.50 },
      { id: 'gc6', brand: 'Acidown', generic: 'Pantoprazole', strength: '40 mg', manufacturer: 'Meridian Remedies (demo)', pack: 'Strip of 10 tablets', quantity: 0, ptr: 28.50, ptc: 39.00 },
    ],
  },
  {
    id: 'hazratganj-medicines',
    name: 'Hazratganj Community Pharmacy',
    type: 'Retail',
    license: 'DEMO-UP-LKO-20/21-002',
    address: '24 Station Arcade, Hazratganj, Lucknow, Uttar Pradesh 226001',
    pharmacist: 'Rohan Mishra',
    registration: 'DEMO-UPPC-05136',
    updated: '2026-12-22',
    medicines: [
      { id: 'hz1', brand: 'Feverwell', generic: 'Paracetamol', strength: '500 mg', pack: 'Strip of 10 tablets', quantity: 36 },
      { id: 'hz2', brand: 'Allerest', generic: 'Cetirizine hydrochloride', strength: '10 mg', pack: 'Strip of 10 tablets', quantity: 0 },
      { id: 'hz3', brand: 'Hydra Go', generic: 'Oral rehydration salts', strength: '20.5 g', pack: '1 sachet', quantity: 9 },
    ],
  },
  {
    id: 'ganga-health',
    name: 'Ganga Health Hospital Pharmacy',
    type: 'Hospital-attached',
    license: 'DEMO-UP-VNS-20/21-003',
    address: '8 Lake Road, Lanka, Varanasi, Uttar Pradesh 221005',
    pharmacist: 'Nisha Singh',
    registration: 'DEMO-UPPC-06320',
    updated: '2026-12-23',
    medicines: [
      { id: 'gh1', brand: 'Feverwell', generic: 'Paracetamol', strength: '500 mg', manufacturer: 'Riverbend Pharma (demo)', pack: 'Strip of 10 tablets', quantity: 54, ptr: 8.60, ptc: 12.50 },
      { id: 'gh2', brand: 'Pressurel', generic: 'Amlodipine', strength: '5 mg', manufacturer: 'Riverbend Pharma (demo)', pack: 'Strip of 10 tablets', quantity: 4, ptr: 12.75, ptc: 18.50 },
      { id: 'gh3', brand: 'Acidown', generic: 'Pantoprazole', strength: '40 mg', manufacturer: 'Meridian Remedies (demo)', pack: 'Strip of 10 tablets', quantity: 23, ptr: 29.00, ptc: 40.00 },
    ],
  },
];

export const sampleDirectory = {
  pharmacies: pharmacies.map(({ id, name }) => ({ id, name })),
  demoOwners: [
    { mobile: '0000000001', pharmacyIds: ['gomti-care'] },
    { mobile: '0000000002', pharmacyIds: ['hazratganj-medicines'] },
    { mobile: '0000000003', pharmacyIds: ['gomti-care', 'ganga-health'] },
  ],
};
