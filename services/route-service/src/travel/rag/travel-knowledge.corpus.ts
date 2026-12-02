import type { KnowledgeDocument } from './rag.types';

/**
 * Curated Vietnamese travel knowledge corpus used as the seed source for
 * `travel_knowledge_docs` in MySQL and as an automatic in-memory fallback
 * when running without a migrated database.
 */
export const TRAVEL_KNOWLEDGE_CORPUS: KnowledgeDocument[] = [
  // ======================== ĐÀ NẴNG ========================
  {
    slug: 'da-nang-dragon-bridge-night',
    city: 'Đà Nẵng',
    category: 'landmark',
    title: 'Cầu Rồng & Phố đi bộ Bạch Đằng về đêm',
    content:
      'Cầu Rồng phun lửa và nước lúc 21:00 thứ Sáu, thứ Bảy, Chủ nhật và các ngày lễ lớn. Nên có mặt từ 20:20 tại đầu cầu phía đường Trần Hưng Đạo hoặc phố đi bộ Bạch Đằng để có góc nhìn thoáng, tránh kẹt xe trên mặt cầu.',
    tags: ['cầu rồng', 'phun lửa', 'buổi tối', 'miễn phí', 'chụp ảnh', 'sông hàn'],
    metadata: { placeId: 'dragon-bridge', bestTime: '20:20 - 21:30', hours: 'Cả ngày', estimatedCostVnd: 0, region: 'Miền Trung' },
  },
  {
    slug: 'da-nang-my-khe-beach',
    city: 'Đà Nẵng',
    category: 'nature',
    title: 'Biển Mỹ Khê — Tắm biển, bình minh & thể thao nước',
    content:
      'Biển Mỹ Khê có bờ cát mịn, sóng êm, đẹp nhất khung 05:15–07:30 sáng ngắm bình minh hoặc 16:30–18:00 chiều. Khu bãi tắm Phạm Văn Đồng có khu gửi đồ, tắm nước ngọt 10.000đ–20.000đ và khu thuê ghế dù 40.000đ–60.000đ.',
    tags: ['biển mỹ khê', 'bình minh', 'tắm biển', 'gia đình', 'lướt sóng', 'hoàng hôn'],
    metadata: { placeId: 'my-khe', bestTime: '05:30 - 07:30', hours: 'Cả ngày', estimatedCostVnd: 50000, region: 'Miền Trung' },
  },
  {
    slug: 'da-nang-son-tra-linh-ung',
    city: 'Đà Nẵng',
    category: 'nature',
    title: 'Bán đảo Sơn Trà, Chùa Linh Ứng & Đỉnh Bàn Cờ',
    content:
      'Cung đường ven biển Hoàng Sa lên Chùa Linh Ứng (tượng Phật Quan Âm 67m, miễn phí vé vào cửa) rất đẹp vào buổi sáng 07:30–10:30. Lưu ý: đường lên Đỉnh Bàn Cờ và Cây Đa Ngàn Năm dốc cao, chỉ được chạy xe số hoặc ô tô, không chạy xe tay ga để đảm bảo an toàn phanh khi đổ đèo.',
    tags: ['sơn trà', 'chùa linh ứng', 'tâm linh', 'xe số', 'cảnh đẹp', 'voọc chà vá'],
    metadata: { placeId: 'son-tra', bestTime: '07:30 - 10:30', hours: '06:00 - 18:00', estimatedCostVnd: 80000, region: 'Miền Trung' },
  },
  {
    slug: 'da-nang-ba-na-hills-guide',
    city: 'Đà Nẵng',
    category: 'landmark',
    title: 'Kinh nghiệm đi Bà Nà Hills & Cầu Vàng tránh đông',
    content:
      'Bà Nà Hills cách trung tâm Đà Nẵng ~28 km về phía tây. Vé cáp treo người lớn khoảng 900.000đ–950.000đ (combo buffet trưa ~1.250.000đ). Nên xuất phát từ 07:30 sáng để đi chuyến cáp đầu tiên chụp Cầu Vàng ít người và mang thêm áo khoác nhẹ vì trên đỉnh mát hơn trung tâm 6–8°C.',
    tags: ['bà nà hills', 'cầu vàng', 'cáp treo', 'gia đình', 'săn ảnh', 'cả ngày'],
    metadata: { placeId: 'ba-na-hills', bestTime: '07:30 - 15:30', hours: '08:00 - 17:00', estimatedCostVnd: 900000, region: 'Miền Trung' },
  },
  {
    slug: 'da-nang-ngu-hanh-son',
    city: 'Đà Nẵng',
    category: 'culture',
    title: 'Danh thắng Ngũ Hành Sơn & Làng đá Non Nước',
    content:
      'Quần thể Ngũ Hành Sơn nằm trên trục đường đi Hội An, thuận tiện ghép lịch trình buổi chiều 14:30–17:00. Vé tham quan ngọn Thủy Sơn 40.000đ, động Âm Phủ 20.000đ; có thang máy kính 15.000đ/chiều rất phù hợp người lớn tuổi hoặc gia đình có trẻ nhỏ tránh leo bậc đá.',
    tags: ['ngũ hành sơn', 'hang động', 'thang máy', 'gia đình', 'văn hóa', 'hội an'],
    metadata: { placeId: 'ngu-hanh-son', bestTime: '14:30 - 17:00', hours: '07:00 - 17:30', estimatedCostVnd: 80000, region: 'Miền Trung' },
  },
  {
    slug: 'da-nang-food-seafood-con-market',
    city: 'Đà Nẵng',
    category: 'food',
    title: 'Ẩm thực Đà Nẵng: Chợ Cồn, Mì Quảng & Hải sản bình dân Mỹ Khê',
    content:
      'Chợ Cồn (đường Hùng Vương) mở khu ẩm thực chiều từ 15:00–19:00 với bánh tráng cuốn thịt heo, bánh xèo, chè xoa xoa hạt lựu chỉ 20.000đ–50.000đ/món. Buổi tối ăn hải sản tươi nên chọn các quán niêm yết giá rõ trên đường Võ Nguyên Giáp hoặc Hồ Nghinh (ngân sách 200.000đ–350.000đ/người).',
    tags: ['ẩm thực', 'chợ cồn', 'hải sản', 'mì quảng', 'tiết kiệm', 'đặc sản', 'mỹ khê'],
    metadata: { placeId: 'con-market', bestTime: '15:30 - 20:30', hours: '07:00 - 22:30', estimatedCostVnd: 180000, region: 'Miền Trung' },
  },
  {
    slug: 'da-nang-local-transport-tips',
    city: 'Đà Nẵng',
    category: 'transport',
    title: 'Di chuyển nội đô Đà Nẵng & Kết nối bến xe trung tâm',
    content:
      'Bến xe Trung tâm Đà Nẵng (Tôn Đức Thắng, Liên Chiểu) cách cầu Rồng ~7 km (~15 phút đi Grab/taxi giá 90.000đ–120.000đ). Thuê xe máy giao tận khách sạn giá 120.000đ–160.000đ/ngày. Tuyến đường biển Võ Nguyên Giáp rất rộng, dễ đi bằng cả xe máy lẫn ô tô.',
    tags: ['di chuyển', 'bến xe', 'thuê xe máy', 'grab', 'taxi', 'nội đô'],
    metadata: { region: 'Miền Trung' },
  },

  // ======================== HUẾ ========================
  {
    slug: 'hue-imperial-city-dai-noi',
    city: 'Huế',
    category: 'culture',
    title: 'Đại Nội Huế — Cố đô triều Nguyễn',
    content:
      'Đại Nội Huế mở cửa từ 07:00–17:30 (mùa hè mở sớm hơn). Vé người lớn 200.000đ; nên mua vé tuyến ghép Đại Nội + 2 lăng (Minh Mạng, Khải Định hoặc Tự Đức) giá 420.000đ tiết kiệm hơn nhiều. Nên tham quan từ 07:30–10:30 sáng trước khi nắng gắt và thuê xe điện nội khu nếu đi cùng gia đình.',
    tags: ['đại nội huế', 'di sản', 'cung đình', 'lịch sử', 'buổi sáng', 'vé tuyến'],
    metadata: { placeId: 'dai-noi', bestTime: '07:30 - 10:30', hours: '07:00 - 17:30', estimatedCostVnd: 200000, region: 'Miền Trung' },
  },
  {
    slug: 'hue-thien-mu-perfume-river',
    city: 'Huế',
    category: 'culture',
    title: 'Chùa Thiên Mụ, Sông Hương & Nghe Ca Huế buổi tối',
    content:
      'Chùa Thiên Mụ miễn phí vé vào cửa, đẹp nhất lúc 15:30–17:30 ngắm hoàng hôn trên sông Hương. Sau 19:00 có thể dạo cầu gỗ Lim, phố đi bộ Nguyễn Đình Chiểu hoặc đi thuyền rồng nghe Ca Huế trên sông (100.000đ–150.000đ/người).',
    tags: ['chùa thiên mụ', 'sông hương', 'hoàng hôn', 'ca huế', 'thư giãn', 'buổi tối'],
    metadata: { placeId: 'thien-mu', bestTime: '15:30 - 20:30', hours: '06:00 - 21:00', estimatedCostVnd: 120000, region: 'Miền Trung' },
  },
  {
    slug: 'hue-tu-duc-tomb-heritage',
    city: 'Huế',
    category: 'culture',
    title: 'Lăng Tự Đức & Đồi Vọng Cảnh',
    content:
      'Lăng Tự Đức (Khiêm Lăng) có hồ Lưu Khiêm và rừng thông rợp bóng mát, vé vào cửa 150.000đ/người lớn, cách trung tâm 6 km. Rất hợp kết hợp làng hương Thủy Xuân (cách 800m, chụp ảnh miễn phí hoặc mua hương ủng hộ) trong cùng một buổi chiều.',
    tags: ['lăng tự đức', 'làng hương', 'chụp ảnh', 'yên tĩnh', 'cổ kính'],
    metadata: { placeId: 'tu-duc-tomb', bestTime: '14:00 - 16:30', hours: '07:00 - 17:30', estimatedCostVnd: 150000, region: 'Miền Trung' },
  },
  {
    slug: 'hue-food-specialties',
    city: 'Huế',
    category: 'food',
    title: 'Bản đồ ẩm thực Huế: Bún bò, Cơm hến, Bánh bèo lọc & Chè hẻm',
    content:
      'Ẩm thực Huế có chi phí rất mềm: bún bò Huế sáng 35.000đ–50.000đ, cơm hến/bún hến 15.000đ–25.000đ, bánh bèo nậm lọc 30.000đ–45.000đ, chè hẻm Hùng Vương 15.000đ/ly và cà phê muối 25.000đ–35.000đ. Ngân sách ăn uống cả ngày tại Huế chỉ khoảng 150.000đ–250.000đ/người.',
    tags: ['bún bò huế', 'cơm hến', 'cà phê muối', 'ẩm thực', 'tiết kiệm', 'đặc sản'],
    metadata: { placeId: 'bun-bo', bestTime: '07:00 - 21:00', hours: '06:00 - 21:30', estimatedCostVnd: 60000, region: 'Miền Trung' },
  },
  {
    slug: 'hue-transport-tips',
    city: 'Huế',
    category: 'transport',
    title: 'Di chuyển tại Huế & Thời tiết mùa mưa',
    content:
      'Các điểm trong trung tâm Huế khá gần nhau, đi xe máy (120.000đ/ngày) hoặc GrabBike/GrabCar rất tiện và ít kẹt xe. Tháng 10–12 Huế thường có mưa phùn, nên chuẩn bị áo mưa mỏng và ưu tiên taxi/ô tô nếu đi tuyến các lăng ngoại thành.',
    tags: ['di chuyển', 'mùa mưa', 'xe máy', 'taxi', 'bến xe phía nam'],
    metadata: { region: 'Miền Trung' },
  },

  // ======================== HỘI AN ========================
  {
    slug: 'hoi-an-ancient-town-lanterns',
    city: 'Hội An',
    category: 'culture',
    title: 'Phố cổ Hội An, Chùa Cầu & Thả hoa đăng sông Hoài',
    content:
      'Phố cổ cấm xe máy/ô tô từ 09:00–11:00 và 15:00–21:30. Vé tham quan di sản 80.000đ (khách Việt) / 120.000đ (khách quốc tế) gồm 3–5 điểm nhà cổ, hội quán. Nên dạo phố lúc 16:00 đón nắng vàng, xem lên đèn lồng lúc 18:00 và đi thuyền hoa đăng sông Hoài (150.000đ/thuyền 1–3 người).',
    tags: ['phố cổ hội an', 'chùa cầu', 'đèn lồng', 'đi bộ', 'chụp ảnh', 'sông hoài'],
    metadata: { placeId: 'ancient-town', bestTime: '16:00 - 20:30', hours: '08:00 - 22:00', estimatedCostVnd: 120000, region: 'Miền Trung' },
  },
  {
    slug: 'hoi-an-food-cao-lau-banh-mi',
    city: 'Hội An',
    category: 'food',
    title: 'Đặc sản Hội An: Cao lầu, Cơm gà, Bánh mì & Nước Mót',
    content:
      'Nên thử cao lầu (40.000đ–55.000đ), cơm gà Bà Buội/Bà Nga (45.000đ–65.000đ), bánh mì Phượng/Madam Khánh (30.000đ–40.000đ), nước thảo mộc Mót (18.000đ) và chè bắp Cẩm Nam. Buổi sáng sớm 07:00–09:00 quán ít xếp hàng hơn nhiều so với buổi tối.',
    tags: ['cao lầu', 'cơm gà', 'bánh mì', 'ẩm thực', 'tiết kiệm', 'đặc sản'],
    metadata: { bestTime: '08:00 - 20:00', estimatedCostVnd: 120000, region: 'Miền Trung' },
  },
  {
    slug: 'hoi-an-thanh-ha-an-bang',
    city: 'Hội An',
    category: 'culture',
    title: 'Làng gốm Thanh Hà, Rừng dừa Bảy Mẫu & Biển An Bàng',
    content:
      'Làng gốm Thanh Hà cách phố cổ 3 km (vé 35.000đ, tặng 1 sản phẩm tò he đất nung), đi xe đạp hoặc xe máy mất 10 phút. Rừng dừa Bảy Mẫu (thuyền thúng ~150.000đ–200.000đ/thuyền 2 người) và bãi biển An Bàng hợp lịch trình buổi sáng trước khi vào phố cổ buổi chiều.',
    tags: ['làng gốm thanh hà', 'xe đạp', 'gia đình', 'trải nghiệm', 'biển an bàng'],
    metadata: { placeId: 'thanh-ha-pottery', bestTime: '08:30 - 11:00', hours: '08:00 - 17:30', estimatedCostVnd: 35000, region: 'Miền Trung' },
  },

  // ======================== QUẢNG BÌNH ========================
  {
    slug: 'quang-binh-phong-nha-thien-duong',
    city: 'Quảng Bình',
    category: 'nature',
    title: 'Động Phong Nha & Động Thiên Đường — Di sản hang động',
    content:
      'Khu vực Phong Nha cách trung tâm Đồng Hới ~45 km (~1 giờ di chuyển bằng ô tô hoặc xe tour). Vé Động Phong Nha 150.000đ + thuyền sông Son 550.000đ/thuyền (tối đa 12 khách, có thể ghép đoàn tại bến). Vé Động Thiên Đường 250.000đ + xe điện khứ hồi 100.000đ–200.000đ/xe. Nên đi từ 07:30 sáng để kịp ghép cả 2 động trong 1 ngày.',
    tags: ['phong nha', 'động thiên đường', 'hang động', 'di sản', 'thiên nhiên', 'ô tô'],
    metadata: { placeId: 'phong-nha', bestTime: '07:30 - 15:30', hours: '07:30 - 16:30', estimatedCostVnd: 450000, region: 'Miền Trung' },
  },
  {
    slug: 'quang-binh-nhat-le-quang-phu-food',
    city: 'Quảng Bình',
    category: 'food',
    title: 'Biển Nhật Lệ, Đồi cát Quang Phú & Hải sản Đồng Hới',
    content:
      'Đồi cát Quang Phú cách Đồng Hới 8 km, đẹp nhất 06:00 sáng hoặc 16:00 chiều (thuê ván trượt cát 30.000đ). Sau đó tắm biển Nhật Lệ và thưởng thức cháo canh cá lóc (30.000đ–40.000đ), bánh bột lọc, mực nhảy/hải sản dọc đường Trương Pháp (200.000đ–300.000đ/người).',
    tags: ['biển nhật lệ', 'đồi cát quang phú', 'hải sản', 'cháo canh', 'hoàng hôn'],
    metadata: { placeId: 'nhat-le', bestTime: '16:00 - 20:00', hours: 'Cả ngày', estimatedCostVnd: 220000, region: 'Miền Trung' },
  },

  // ======================== HÀ NỘI ========================
  {
    slug: 'ha-noi-old-quarter-hoan-kiem',
    city: 'Hà Nội',
    category: 'culture',
    title: 'Hồ Hoàn Kiếm, Phố cổ Hà Nội & Phố đi bộ cuối tuần',
    content:
      'Khu vực Hồ Hoàn Kiếm đi bộ rất dễ chịu vào sáng sớm 06:00–08:30 hoặc tối cuối tuần (từ 19:00 thứ Sáu đến hết Chủ nhật cấm xe quanh hồ). Nên kết hợp thăm Đền Ngọc Sơn (vé 30.000đ), nhà hát múa rối nước Thăng Long (100.000đ–200.000đ) và uống cà phê trứng phố Nguyễn Hữu Huân.',
    tags: ['hồ hoàn kiếm', 'phố cổ', 'đi bộ', 'cà phê trứng', 'cuối tuần', 'văn hóa'],
    metadata: { placeId: 'hoan-kiem-lake', bestTime: '06:30 - 09:00', hours: 'Cả ngày', estimatedCostVnd: 30000, region: 'Miền Bắc' },
  },
  {
    slug: 'ha-noi-ba-dinh-van-mieu',
    city: 'Hà Nội',
    category: 'landmark',
    title: 'Lăng Bác & Văn Miếu - Quốc Tử Giám',
    content:
      'Lăng Chủ tịch Hồ Chí Minh mở cửa sáng thứ Ba, Tư, Năm, Bảy, Chủ nhật (đóng cửa thứ Hai và thứ Sáu); yêu cầu trang phục lịch sự, không mang túi xách lớn. Văn Miếu mở cửa 08:00–17:00 (vé 70.000đ/người lớn), cách Lăng Bác chỉ 1,5 km nên rất dễ đi liền trong 1 buổi sáng.',
    tags: ['lăng bác', 'văn miếu', 'lịch sử', 'buổi sáng', 'di sản'],
    metadata: { placeId: 'temple-of-literature', bestTime: '07:30 - 11:00', hours: '08:00 - 17:00', estimatedCostVnd: 70000, region: 'Miền Bắc' },
  },
  {
    slug: 'ha-noi-food-and-transport',
    city: 'Hà Nội',
    category: 'food',
    title: 'Ẩm thực đường phố & Di chuyển nội đô Hà Nội',
    content:
      'Phở bò sáng, bún chả trưa (45.000đ–65.000đ), chả cá Lã Vọng (150.000đ–200.000đ), bún thang và phở cuốn Ngũ Xã là các món đặc trưng. Lưu ý giờ cao điểm 07:30–08:45 và 17:00–19:00 thường ùn tắc mạnh; trong phố cổ ưu tiên đi bộ hoặc xe buýt điện/GrabBike.',
    tags: ['phở', 'bún chả', 'ẩm thực', 'giao thông', 'tiết kiệm', 'phố cổ'],
    metadata: { region: 'Miền Bắc' },
  },

  // ======================== TP. HỒ CHÍ MINH ========================
  {
    slug: 'hcm-district1-heritage-walk',
    city: 'Hồ Chí Minh',
    category: 'culture',
    title: 'Cung đường di sản Quận 1: Dinh Độc Lập, Nhà thờ Đức Bà, Bưu điện & Chợ Bến Thành',
    content:
      'Cụm Dinh Độc Lập (vé 40.000đ, mở 08:00–15:30), Nhà thờ Đức Bà, Bưu điện Thành phố, Đường sách Nguyễn Văn Bình và Chợ Bến Thành đều nằm trong bán kính 1,2 km. Có thể đi bộ hoặc mua vé xe buýt 2 tầng Hop-on Hop-off (150.000đ) để tham quan gọn trong nửa ngày.',
    tags: ['dinh độc lập', 'nhà thờ đức bà', 'chợ bến thành', 'đi bộ', 'quận 1', 'di sản'],
    metadata: { placeId: 'reunification-palace', bestTime: '08:00 - 11:30', hours: '08:00 - 17:00', estimatedCostVnd: 40000, region: 'Miền Nam' },
  },
  {
    slug: 'hcm-food-nightlife-transport',
    city: 'Hồ Chí Minh',
    category: 'food',
    title: 'Ẩm thực Sài Gòn, Phố đi bộ Nguyễn Huệ & Kết nối bến xe',
    content:
      'Cơm tấm sườn bì chả (45.000đ–70.000đ), hủ tiếu, bánh mì Huỳnh Hoa, ốc Quận 4 (150.000đ–250.000đ/người) và cà phê bệt sáng là trải nghiệm đặc trưng. Bến xe Miền Đông mới (Thủ Đức) kết nối thẳng tuyến Metro số 1 về ga Bến Thành rất nhanh, tránh kẹt xe cửa ngõ.',
    tags: ['cơm tấm', 'ốc quận 4', 'ẩm thực', 'metro', 'bến xe miền đông', 'buổi tối'],
    metadata: { region: 'Miền Nam' },
  },

  // ======================== NHA TRANG ========================
  {
    slug: 'nha-trang-beach-ponagar-mudbath',
    city: 'Nha Trang',
    category: 'nature',
    title: 'Biển Trần Phú, Tháp Bà Ponagar & Tắm bùn khoáng nóng',
    content:
      'Bãi biển dọc đường Trần Phú nước trong và mát vào sáng sớm 06:00–08:30. Tháp Bà Ponagar (vé 30.000đ, mở 06:00–17:30) nằm ngay cầu Xóm Bóng, rất gần các khu tắm bùn khoáng I-Resort / Tháp Bà (250.000đ–350.000đ/người) để thư giãn buổi chiều.',
    tags: ['biển nha trang', 'tháp bà ponagar', 'tắm bùn', 'thư giãn', 'gia đình'],
    metadata: { placeId: 'po-nagar-cham-towers', bestTime: '06:30 - 16:30', hours: '06:00 - 17:30', estimatedCostVnd: 30000, region: 'Miền Trung' },
  },
  {
    slug: 'nha-trang-vinwonders-and-food',
    city: 'Nha Trang',
    category: 'landmark',
    title: 'VinWonders Hòn Tre & Ẩm thực Nha Trang',
    content:
      'VinWonders Nha Trang trên đảo Hòn Tre cần trọn 1 ngày (vé khoảng 880.000đ–950.000đ gồm cáp treo/cano 2 chiều; nên xem Tata Show lúc 19:30 trước khi về đất liền). Đặc sản nên thử: bún sứa, nem nướng Ninh Hòa (50.000đ–70.000đ), bánh căn mực và hải sản khu Tháp Bà.',
    tags: ['vinwonders', 'hòn tre', 'nem nướng', 'bún sứa', 'hải sản', 'gia đình'],
    metadata: { placeId: 'vinpearl-land', bestTime: '08:30 - 20:00', hours: '08:00 - 20:00', estimatedCostVnd: 880000, region: 'Miền Trung' },
  },

  // ======================== ĐÀ LẠT ========================
  {
    slug: 'da-lat-xuan-huong-valley-culan',
    city: 'Đà Lạt',
    category: 'nature',
    title: 'Hồ Xuân Hương, Thung lũng Tình Yêu & Cung đường Suối Vàng - Làng Cù Lần',
    content:
      'Buổi sáng dạo Hồ Xuân Hương uống sữa đậu nành nóng hoặc cà phê săn mây; Thung lũng Tình Yêu cách trung tâm 6 km (vé ~250.000đ). Làng Cù Lần nằm hướng Suối Vàng cách trung tâm 20 km (~35 phút chạy xe qua đồi thông), thích hợp ghép cùng Cây Thông Cô Đơn hoặc Ma Rừng Lữ Quán trong 1 buổi.',
    tags: ['hồ xuân hương', 'thung lũng tình yêu', 'làng cù lần', 'săn mây', 'đồi thông', 'chữa lành'],
    metadata: { placeId: 'xuan-huong-lake', bestTime: '06:30 - 16:00', hours: '07:00 - 17:00', estimatedCostVnd: 100000, region: 'Miền Nam' },
  },
  {
    slug: 'da-lat-food-weather-transport',
    city: 'Đà Lạt',
    category: 'food',
    title: 'Ẩm thực đêm Đà Lạt & Lưu ý thời tiết, đường dốc',
    content:
      'Đêm Đà Lạt lạnh 13–17°C, rất hợp ăn lẩu gà lá é (200.000đ–300.000đ/nồi 2–3 người), bánh căn sáng (35.000đ), bánh ướt lòng gà (45.000đ), bánh tráng nướng và sữa đậu nành nóng. Nhiều con đường có dốc cao & sương mù sớm, đi gia đình hoặc người tay lái yếu nên chọn ô tô 4–7 chỗ thay vì xe máy.',
    tags: ['lẩu gà lá é', 'bánh căn', 'chợ đêm', 'thời tiết lạnh', 'đường dốc', 'ô tô', 'tiết kiệm'],
    metadata: { bestTime: '17:30 - 22:00', estimatedCostVnd: 160000, region: 'Miền Nam' },
  },
];
