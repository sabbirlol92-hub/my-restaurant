import { PrismaClient, Role } from '@prisma/client'
import bcrypt from 'bcryptjs'
import { randomBytes } from 'node:crypto'

const prisma = new PrismaClient()
const tk = (bdt: number) => Math.round(bdt * 100)

const DEFAULT_THEME = {
  preset: 'warm',
  primary: '#1F5A3D',
  accent: '#E0A526',
  button: '#1F5A3D',
  fontEn: 'space-grotesk',
  fontBn: 'hind-siliguri',
}

async function ensureStorageBucket() {
  const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) {
    console.log('Skipping storage bucket: Supabase service credentials missing')
    return
  }
  const res = await fetch(`${url}/storage/v1/bucket`, {
    method: 'POST',
    headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      id: 'assets',
      name: 'assets',
      public: true,
      file_size_limit: 4 * 1024 * 1024,
      allowed_mime_types: ['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'],
    }),
  })
  console.log(res.ok ? 'Created storage bucket "assets"' : `Storage bucket: ${res.status} (likely exists)`)
}

async function main() {
  await ensureStorageBucket()

  await prisma.settings.upsert({
    where: { id: 1 },
    update: {},
    create: {
      id: 1,
      restaurantName: 'Shorshe Kitchen',
      restaurantNameBn: 'সর্ষে কিচেন',
      tagline: 'Home-style Bangladeshi, served with mustard and heart',
      taglineBn: 'ঘরোয়া বাংলাদেশি স্বাদ, সর্ষে আর ভালোবাসায়',
      address: 'House 27, Road 7/A, Dhanmondi, Dhaka 1209',
      phone: '+880 1711-000000',
      binNumber: '004567891-0101',
      vatPercent: 5,
      serviceChargePercent: 5,
      serviceChargeDineInOnly: true,
      cashEnabled: true,
      bkashNumber: '01711000001',
      bkashLabel: 'bKash Merchant (Payment)',
      nagadNumber: '01811000002',
      nagadLabel: 'Nagad Personal (Send Money)',
      rocketNumber: '017110000034',
      rocketLabel: 'Rocket Personal (Send Money)',
      theme: DEFAULT_THEME,
      draftTheme: DEFAULT_THEME,
      cannedReplies: [
        'Coming right away!',
        'Your food is being prepared.',
        'A waiter is on the way to your table.',
        'Thank you! Your payment has been received.',
        'আপনার খাবার তৈরি হচ্ছে।',
      ],
    },
  })

  const sharedPassword = process.env.SEED_STAFF_PASSWORD ?? randomBytes(9).toString('base64url')
  const passwordHash = await bcrypt.hash(sharedPassword, 10)
  const staff: { name: string; email: string; role: Role; pin: string }[] = [
    { name: 'Rahim Chowdhury', email: 'owner@shorshe.kitchen', role: 'OWNER', pin: '1111' },
    { name: 'Nusrat Jahan', email: 'manager@shorshe.kitchen', role: 'MANAGER', pin: '2222' },
    { name: 'Tanvir Ahmed', email: 'cashier@shorshe.kitchen', role: 'CASHIER', pin: '3333' },
    { name: 'Sumon Mia', email: 'waiter@shorshe.kitchen', role: 'WAITER', pin: '4444' },
    { name: 'Jamal Hossain', email: 'rider@shorshe.kitchen', role: 'RIDER', pin: '5555' },
    { name: 'Abdul Karim', email: 'kitchen@shorshe.kitchen', role: 'KITCHEN', pin: '6666' },
  ]
  let createdStaff = 0
  for (const s of staff) {
    const exists = await prisma.staff.findUnique({ where: { email: s.email } })
    if (exists) continue
    await prisma.staff.create({
      data: { name: s.name, email: s.email, role: s.role, passwordHash, pinHash: await bcrypt.hash(s.pin, 10) },
    })
    createdStaff++
  }
  if (createdStaff > 0) {
    console.log(`Seeded ${createdStaff} staff accounts. Shared initial password: ${sharedPassword}`)
    console.log('Change these passwords from /admin/staff before going live.')
  }

  if ((await prisma.diningTable.count()) === 0) {
    const zones = ['Main Hall', 'Main Hall', 'Main Hall', 'Main Hall', 'Family Cabin', 'Family Cabin', 'Rooftop', 'Rooftop']
    for (let i = 0; i < zones.length; i++) {
      await prisma.diningTable.create({
        data: { number: i + 1, name: `Table ${i + 1}`, zone: zones[i], capacity: zones[i] === 'Family Cabin' ? 8 : 4 },
      })
    }
  }

  if ((await prisma.deliveryZone.count()) === 0) {
    await prisma.deliveryZone.createMany({
      data: [
        { name: 'Dhanmondi', nameBn: 'ধানমন্ডি', fee: tk(40), freeAbove: tk(1500), etaMinutes: 30, sort: 1 },
        { name: 'Mohammadpur', nameBn: 'মোহাম্মদপুর', fee: tk(60), freeAbove: tk(2000), etaMinutes: 40, sort: 2 },
        { name: 'Lalmatia', nameBn: 'লালমাটিয়া', fee: tk(50), freeAbove: tk(1800), etaMinutes: 35, sort: 3 },
        { name: 'Gulshan / Banani', nameBn: 'গুলশান / বনানী', fee: tk(120), freeAbove: null, etaMinutes: 60, sort: 4 },
      ],
    })
  }

  if ((await prisma.category.count()) === 0) {
    const rice = await prisma.category.create({ data: { name: 'Rice & Biryani', nameBn: 'ভাত ও বিরিয়ানি', sort: 1 } })
    const curry = await prisma.category.create({ data: { name: 'Curries', nameBn: 'তরকারি', sort: 2 } })
    const snacks = await prisma.category.create({ data: { name: 'Street Snacks', nameBn: 'স্ট্রিট স্ন্যাকস', sort: 3 } })
    const drinks = await prisma.category.create({ data: { name: 'Drinks & Desserts', nameBn: 'পানীয় ও মিষ্টান্ন', sort: 4 } })

    const portion = (extra: number) => ({
      name: 'Portion',
      nameBn: 'পরিমাণ',
      minSelect: 1,
      maxSelect: 1,
      options: {
        create: [
          { name: 'Half', nameBn: 'হাফ', price: 0, sort: 1 },
          { name: 'Full', nameBn: 'ফুল', price: tk(extra), sort: 2 },
        ],
      },
    })
    const spice = {
      name: 'Spice level',
      nameBn: 'ঝাল',
      minSelect: 1,
      maxSelect: 1,
      sort: 2,
      options: {
        create: [
          { name: 'Mild', nameBn: 'কম ঝাল', sort: 1 },
          { name: 'Medium', nameBn: 'মাঝারি', sort: 2 },
          { name: 'Hot', nameBn: 'বেশি ঝাল', sort: 3 },
        ],
      },
    }

    await prisma.menuItem.create({
      data: {
        categoryId: rice.id, name: 'Mutton Kacchi Biryani', nameBn: 'মাটন কাচ্চি বিরিয়ানি',
        description: 'Old Dhaka style, slow-dum basmati with tender mutton, aloo and egg.',
        descriptionBn: 'পুরান ঢাকার স্টাইলে দমে রান্না বাসমতি, খাসির মাংস, আলু ও ডিম।',
        price: tk(420), imageUrl: '/menu/kacchi.png', station: 'RICE', sort: 1,
        modifierGroups: {
          create: [
            portion(300),
            { name: 'Add-ons', nameBn: 'অতিরিক্ত', minSelect: 0, maxSelect: 3, sort: 3, options: { create: [
              { name: 'Extra egg', nameBn: 'অতিরিক্ত ডিম', price: tk(30) },
              { name: 'Extra aloo', nameBn: 'অতিরিক্ত আলু', price: tk(25) },
              { name: 'Jali kabab', nameBn: 'জালি কাবাব', price: tk(90) },
            ] } },
          ],
        },
      },
    })
    await prisma.menuItem.create({
      data: {
        categoryId: rice.id, name: 'Beef Tehari', nameBn: 'বিফ তেহারি',
        description: 'Mustard-oil rice with small-cut beef and green chillies.',
        descriptionBn: 'সরিষার তেলে রান্না চাল, ছোট টুকরো গরুর মাংস ও কাঁচা মরিচ।',
        price: tk(260), imageUrl: '/menu/tehari.png', station: 'RICE', sort: 2,
        modifierGroups: { create: [portion(160), spice] },
      },
    })
    await prisma.menuItem.create({
      data: {
        categoryId: curry.id, name: 'Shorshe Ilish', nameBn: 'সর্ষে ইলিশ',
        description: 'Padma hilsa in sharp mustard gravy, served with steamed rice.',
        descriptionBn: 'পদ্মার ইলিশ ঝাঁঝালো সর্ষে বাটায়, সাদা ভাতের সাথে।',
        price: tk(650), imageUrl: '/menu/shorshe-ilish.png', station: 'CURRY', sort: 1,
        modifierGroups: { create: [spice] },
      },
    })
    await prisma.menuItem.create({
      data: {
        categoryId: curry.id, name: 'Chicken Roast', nameBn: 'চিকেন রোস্ট',
        description: 'Biye-bari style roast in sweet, nutty gravy.',
        descriptionBn: 'বিয়েবাড়ির স্টাইলে মিষ্টি-মশলাদার রোস্ট।',
        price: tk(220), imageUrl: '/menu/chicken-roast.png', station: 'CURRY', sort: 2,
      },
    })
    await prisma.menuItem.create({
      data: {
        categoryId: curry.id, name: 'Beef Kala Bhuna', nameBn: 'গরুর কালা ভুনা',
        description: 'Chattogram classic, slow-fried until dark and rich.',
        descriptionBn: 'চট্টগ্রামের ঐতিহ্যবাহী, ধীরে ভাজা গাঢ় ভুনা।',
        price: tk(380), imageUrl: '/menu/kala-bhuna.png', station: 'CURRY', sort: 3,
        modifierGroups: { create: [spice, { name: 'Bread', nameBn: 'রুটি', minSelect: 0, maxSelect: 1, sort: 3, options: { create: [
          { name: '2 Paratha', nameBn: '২টি পরোটা', price: tk(40) },
          { name: 'Steamed rice', nameBn: 'সাদা ভাত', price: tk(50) },
        ] } }] },
      },
    })
    await prisma.menuItem.create({
      data: {
        categoryId: snacks.id, name: 'Fuchka (8 pcs)', nameBn: 'ফুচকা (৮ পিস)',
        description: 'Crisp shells, spiced chotpoti filling, tamarind tok.',
        descriptionBn: 'মচমচে ফুচকা, মশলাদার পুর ও তেঁতুলের টক।',
        price: tk(120), imageUrl: '/menu/fuchka.png', station: 'SNACKS', sort: 1,
        modifierGroups: { create: [spice] },
      },
    })
    await prisma.menuItem.create({
      data: {
        categoryId: snacks.id, name: 'Shingara (2 pcs)', nameBn: 'সিঙ্গারা (২ পিস)',
        description: 'Flaky pastry with spiced potato and peanuts.',
        descriptionBn: 'আলু ও বাদামের পুরে মচমচে সিঙ্গারা।',
        price: tk(40), station: 'SNACKS', sort: 2,
      },
    })
    await prisma.menuItem.create({
      data: {
        categoryId: drinks.id, name: 'Borhani', nameBn: 'বোরহানি',
        description: 'Spiced yogurt drink with mint and black salt.',
        descriptionBn: 'পুদিনা ও বিট লবণ দিয়ে মশলাদার দই পানীয়।',
        price: tk(80), imageUrl: '/menu/borhani.png', station: 'DRINKS', sort: 1,
      },
    })
    await prisma.menuItem.create({
      data: {
        categoryId: drinks.id, name: 'Firni', nameBn: 'ফিরনি',
        description: 'Chilled rice pudding in a clay shora.',
        descriptionBn: 'মাটির সরায় ঠাণ্ডা ফিরনি।',
        price: tk(90), imageUrl: '/menu/firni.png', station: 'DRINKS', sort: 2,
      },
    })
    await prisma.menuItem.create({
      data: {
        categoryId: drinks.id, name: 'Mango Lassi', nameBn: 'ম্যাংগো লাচ্ছি',
        description: 'Rajshahi mango, thick yogurt.', descriptionBn: 'রাজশাহীর আম, ঘন দই।',
        price: tk(140), station: 'DRINKS', sort: 3, inStock: false,
      },
    })
  }

  if ((await prisma.comboTemplate.count()) === 0) {
    const step = (sort: number, name: string, nameBn: string, min: number, max: number, options: [string, string, number, string][]) => ({
      sort, name, nameBn, minSelect: min, maxSelect: max,
      options: { create: options.map(([n, nb, p, c], i) => ({ name: n, nameBn: nb, price: tk(p), layerColor: c, sort: i })) },
    })
    await prisma.comboTemplate.create({
      data: {
        name: 'Build-your-own Fried Chicken Platter', nameBn: 'নিজের মতো ফ্রাইড চিকেন প্ল্যাটার',
        description: 'Pick a base, flavour, heat, fries, dips and a drink.',
        descriptionBn: 'বেস, ফ্লেভার, ঝাল, ফ্রাইস, ডিপ ও পানীয় বেছে নিন।',
        basePrice: tk(350), imageUrl: '/menu/platter.png', station: 'FRY',
        steps: {
          create: [
            step(1, 'Base', 'বেস', 1, 1, [['4 pc Wings', '৪ পিস উইংস', 0, '#C98A3B'], ['3 pc Drumsticks', '৩ পিস ড্রামস্টিক', 60, '#B5742C'], ['Boneless Strips', 'বোনলেস স্ট্রিপস', 80, '#D9A14E']]),
            step(2, 'Flavour', 'ফ্লেভার', 1, 1, [['Classic Crispy', 'ক্লাসিক ক্রিসপি', 0, '#E3B469'], ['Kasundi Glaze', 'কাসুন্দি গ্লেজ', 30, '#C9A227'], ['Naga Honey', 'নাগা হানি', 40, '#B4441F']]),
            step(3, 'Heat', 'ঝাল', 1, 1, [['Mild', 'কম', 0, '#F0D9A0'], ['Medium', 'মাঝারি', 0, '#E89A4A'], ['Naga Fire', 'নাগা ফায়ার', 20, '#C2361C']]),
            step(4, 'Fries', 'ফ্রাইস', 1, 1, [['Regular Fries', 'রেগুলার ফ্রাইস', 0, '#F2C94C'], ['Masala Fries', 'মশলা ফ্রাইস', 30, '#D98E2B'], ['No Fries', 'ফ্রাইস ছাড়া', -40, '#E5E1D8']]),
            step(5, 'Dips', 'ডিপ', 0, 2, [['Garlic Mayo', 'গার্লিক মেয়ো', 20, '#F4EBD0'], ['Tamarind Chutney', 'তেঁতুলের চাটনি', 20, '#6B3A1E'], ['Kasundi', 'কাসুন্দি', 20, '#C9A227']]),
            step(6, 'Drinks', 'পানীয়', 0, 1, [['Borhani', 'বোরহানি', 60, '#CFE3C2'], ['Lemon Soda', 'লেবু সোডা', 50, '#E9F2B4'], ['Cola 250ml', 'কোলা ২৫০মিলি', 40, '#3A2418']]),
          ],
        },
      },
    })
  }
  console.log('Seed complete.')
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(() => prisma.$disconnect())
