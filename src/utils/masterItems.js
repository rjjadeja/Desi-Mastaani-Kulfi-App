export const MASTER_ITEMS = [
  { id: 1, name: 'Malai Kulfi', price: 30, size: '65ml', category: 'Stick', defaultQtyPerBox: 25 },
  { id: 2, name: 'Pista Malai', price: 30, size: '65ml', category: 'Stick', defaultQtyPerBox: 25 },
  { id: 3, name: 'Kesar Malai', price: 30, size: '65ml', category: 'Stick', defaultQtyPerBox: 25 },
  { id: 4, name: 'Real Pan', price: 40, size: '65ml', category: 'Stick', defaultQtyPerBox: 25 },
  { id: 5, name: 'Rose Gulkand', price: 40, size: '65ml', category: 'Stick', defaultQtyPerBox: 25 },
  { id: 6, name: 'Chocolate', price: 40, size: '65ml', category: 'Stick', defaultQtyPerBox: 25 },
  { id: 7, name: 'Real Mango', price: 40, size: '65ml', category: 'Stick', defaultQtyPerBox: 25 },
  { id: 8, name: 'Real Jamfal', price: 40, size: '65ml', category: 'Stick', defaultQtyPerBox: 25 },
  { id: 9, name: 'Kesar Pista', price: 50, size: '65ml', category: 'Stick', defaultQtyPerBox: 25 },
  { id: 10, name: 'Falooda Kulfi', price: 50, size: '65ml', category: 'Stick', defaultQtyPerBox: 25 },
  { id: 11, name: 'Rajbhog', price: 50, size: '65ml', category: 'Stick', defaultQtyPerBox: 25 },
  { id: 12, name: 'Real Anjeer', price: 50, size: '65ml', category: 'Stick', defaultQtyPerBox: 25 },
  { id: 13, name: 'Tender Coconut', price: 50, size: '65ml', category: 'Stick', defaultQtyPerBox: 25 },
  { id: 14, name: 'Sugar Free', price: 50, size: '65ml', category: 'Stick', defaultQtyPerBox: 25 },
  { id: 15, name: 'Jamun Pops', price: 50, size: '65ml', category: 'Stick', defaultQtyPerBox: 25 },
  { id: 16, name: 'Choco Trouple', price: 50, size: '65ml', category: 'Stick', defaultQtyPerBox: 25 },
  { id: 17, name: 'Rajwadi Matka', price: 60, size: '100ml', category: 'Matka', defaultQtyPerBox: 20 },
  { id: 18, name: 'Kathiyawadi Matka', price: 60, size: '100ml', category: 'Matka', defaultQtyPerBox: 20 },
  { id: 19, name: 'Dubai Kunafa', price: 80, size: '100ml', category: 'Matka', defaultQtyPerBox: 20 },
];

export const getItemById = (id) => MASTER_ITEMS.find(item => item.id === id);
