export type GpuMatchupGuide = {
  slug: string;
  gpuSlugs: readonly [string, string];
  title: string;
  description: string;
  verdict: string;
  chooseFirst: string;
  chooseSecond: string;
  checks: readonly string[];
  sources: readonly { name: string; url: string }[];
};

const rtx5060Family = {
  name: "NVIDIA · thông số RTX 5060 và 5060 Ti",
  url: "https://www.nvidia.com/en-us/geforce/graphics-cards/50-series/rtx-5060-family/#specs",
};
const rtx5070Family = {
  name: "NVIDIA · thông số RTX 5070 và 5070 Ti",
  url: "https://www.nvidia.com/en-us/geforce/graphics-cards/50-series/rtx-5070-family/#specs",
};
const rtx5080 = {
  name: "NVIDIA · thông số RTX 5080",
  url: "https://www.nvidia.com/en-us/geforce/graphics-cards/50-series/rtx-5080/#specs",
};
const rtx5090 = {
  name: "NVIDIA · thông số RTX 5090",
  url: "https://www.nvidia.com/en-us/geforce/graphics-cards/50-series/rtx-5090/#specs",
};
const rx9070xt = {
  name: "AMD · thông số Radeon RX 9070 XT",
  url: "https://www.amd.com/en/products/graphics/desktops/radeon/9000-series/amd-radeon-rx-9070xt.html",
};
const rocm = {
  name: "AMD · ma trận tương thích ROCm",
  url: "https://rocm.docs.amd.com/projects/radeon-ryzen/en/latest/docs/compatibility.html",
};

export const gpuMatchups = [
  {
    slug: "rtx-5060-8gb-vs-rtx-5060-ti-16gb",
    gpuSlugs: ["rtx-5060-8gb", "rtx-5060-ti-16gb"],
    title: "RTX 5060 8GB vs RTX 5060 Ti 16GB: có đáng lên Ti?",
    description: "Chọn RTX 5060 8GB hay RTX 5060 Ti 16GB khi nâng máy chơi 1080p, dùng texture nặng hoặc muốn chạy AI local. So cả chi phí nguồn.",
    verdict: "RTX 5060 8GB hợp một bản nâng cấp gọn nếu game và thiết lập hiện tại đã vừa bộ nhớ. Bản 5060 Ti 16GB đáng cân nhắc khi bạn cần thêm VRAM cho texture, cảnh dựng hoặc mô hình AI, thay vì chỉ muốn tăng một bậc tên card.",
    chooseFirst: "Chọn 5060 nếu chủ yếu chơi 1080p, có thể giảm texture ở game nặng và muốn giữ chi phí nâng cấp thấp. NVIDIA công bố 145 W cho card và nguồn 550 W cho hệ thống tham chiếu.",
    chooseSecond: "Chọn 5060 Ti 16GB nếu đã gặp cảnh báo thiếu VRAM hoặc muốn giữ bộ texture nặng hơn. Card có thêm dung lượng và số nhân CUDA, nhưng không suy ra FPS chỉ từ hai thông số đó. Mốc tham chiếu là 180 W và nguồn 600 W.",
    checks: [
      "Chạy cùng một cảnh game ở hai mức texture. Nếu mức thấp hơn bớt giật rõ rệt, hãy xem mức dùng VRAM và thời gian dựng từng khung hình, đừng chỉ nhìn FPS trung bình.",
      "Với máy lắp sẵn, kiểm mã bộ nguồn, đầu cấp điện và khoảng trống thật trong vỏ trước khi cân số tiền chênh giữa hai card.",
    ],
    sources: [rtx5060Family],
  },
  {
    slug: "rtx-5060-ti-8gb-vs-rtx-5060-ti-16gb",
    gpuSlugs: ["rtx-5060-ti-8gb", "rtx-5060-ti-16gb"],
    title: "RTX 5060 Ti 8GB vs 16GB: khác gì ngoài dung lượng?",
    description: "Hai bản RTX 5060 Ti có cùng số nhân CUDA nhưng khác VRAM. Xem khi nào 8 GB đã đủ và khi nào bản 16 GB đáng mua.",
    verdict: "Cả hai bản dùng 4.608 CUDA core và GDDR7 theo NVIDIA. 16 GB không mặc định làm tác vụ vừa 8 GB chạy nhanh gấp đôi; lợi ích rõ nhất là khi bản 8 GB phải giảm chất lượng, chuyển dữ liệu qua RAM hoặc không chạy được.",
    chooseFirst: "Chọn 8 GB nếu game, thiết lập và ứng dụng đã đo đều vừa bộ nhớ, và bạn tiết kiệm được một khoản đủ lớn. Một bản có tản tốt và giá hợp lý có thể đáng hơn trả thêm cho VRAM không dùng.",
    chooseSecond: "Chọn 16 GB nếu dùng texture, nhiều lớp dựng, tạo ảnh độ phân giải cao hoặc muốn tăng ngữ cảnh mô hình local. So đúng các bản card cùng phân khúc tản và bảo hành để biết mình trả thêm cho dung lượng hay cho thiết kế.",
    checks: [
      "Đọc thông số VRAM và đối chiếu mã hãng trong tin bán. Tên “RTX 5060 Ti” và nhãn “OC” không cho biết đó là bản 8 GB hay 16 GB.",
      "Nếu đang vướng VRAM, đo lại sau khi giảm thiết lập hoặc context. Xung OC nhỉnh hơn không bù cho dung lượng còn thiếu.",
    ],
    sources: [rtx5060Family],
  },
  {
    slug: "rtx-5060-ti-16gb-vs-rtx-5070-12gb",
    gpuSlugs: ["rtx-5060-ti-16gb", "rtx-5070-12gb"],
    title: "RTX 5060 Ti 16GB vs RTX 5070 12GB: chọn VRAM hay tốc độ?",
    description: "RTX 5060 Ti có nhiều VRAM hơn, RTX 5070 có bus bộ nhớ rộng hơn. Phân biệt tác vụ cần thêm bộ nhớ với tác vụ cần xử lý nhanh.",
    verdict: "Nếu tác vụ cần hơn 12 GB nhưng vẫn vừa 16 GB, RTX 5060 Ti 16GB có lợi thế thiết thực. Khi cả hai đều chứa được tác vụ, hãy thử RTX 5070: NVIDIA công bố số nhân CUDA cao hơn và bus bộ nhớ 192-bit thay vì 128-bit.",
    chooseFirst: "Chọn 5060 Ti nếu cần giữ toàn bộ mô hình trên GPU. Đừng chỉ lấy kích thước file trọng số; còn KV cache khi tăng ngữ cảnh và bộ nhớ mà chương trình giữ riêng. Card có mức điện tham chiếu 180 W.",
    chooseSecond: "Chọn 5070 nếu chủ yếu chơi game hoặc render tác vụ không chạm 12 GB và benchmark cho thấy giảm thời gian đủ nhiều. Dự trù nguồn theo mốc hệ thống tham chiếu 650 W của NVIDIA, so với 600 W của 5060 Ti.",
    checks: [
      "Với LLM, giữ nguyên model, mức lượng tử, ngữ cảnh và backend. Đo tốc độ nạp prompt và sinh token riêng; ghi lại nếu một card phải chuyển bớt lớp sang RAM.",
      "Với render, đo thời gian hoàn thành cùng dự án ở cùng chất lượng, thay vì so tốc độ của hai bài demo khác nhau.",
    ],
    sources: [rtx5060Family, rtx5070Family],
  },
  {
    slug: "rtx-5070-12gb-vs-radeon-rx-9070-xt-16gb",
    gpuSlugs: ["rtx-5070-12gb", "radeon-rx-9070-xt-16gb"],
    title: "RTX 5070 12GB vs RX 9070 XT 16GB: chơi game 1440p chọn gì?",
    description: "RTX 5070 hay RX 9070 XT cho game 1440p, texture và ray tracing? So bộ nhớ, chế độ dựng hình thực tế và nguồn của bản card.",
    verdict: "Nếu mua cho 1440p, bắt đầu bằng các game bạn thật sự chơi. RX 9070 XT có 16 GB để cân nhắc khi texture nặng hơn; RTX 5070 có 12 GB và phù hợp nếu game hay phần mềm của bạn tận dụng tốt các tính năng NVIDIA.",
    chooseFirst: "Chọn RTX 5070 nếu tác vụ bắt buộc CUDA hoặc bạn đã kiểm chứng DLSS ở các game mình chơi. Nguồn tham chiếu NVIDIA là 650 W; kiểm khuyến nghị của chính mã card được báo giá.",
    chooseSecond: "Chọn RX 9070 XT nếu benchmark cùng thiết lập hợp nhu cầu và 16 GB hữu ích cho texture hoặc mod. AMD khuyến nghị nguồn tối thiểu 750 W theo cấu hình tham chiếu; hãng lắp ráp có thể công bố mức khác. Nếu chạy AI, kiểm ROCm cho đúng hệ điều hành và ứng dụng.",
    checks: [
      "So FPS và mức tụt khung hình ở cùng cảnh, cùng độ phân giải. Đo dựng hình gốc trước rồi bật ray tracing hoặc tái tạo độ phân giải ở từng card.",
      "Để tốc độ và độ trễ dễ đối chiếu, không trộn kết quả có tạo khung hình với kết quả chưa bật tính năng này.",
    ],
    sources: [rtx5070Family, rx9070xt, rocm],
  },
  {
    slug: "rtx-5070-ti-16gb-vs-radeon-rx-9070-xt-16gb",
    gpuSlugs: ["rtx-5070-ti-16gb", "radeon-rx-9070-xt-16gb"],
    title: "RTX 5070 Ti 16GB vs RX 9070 XT 16GB: chọn theo phần mềm",
    description: "Cùng 16 GB VRAM, RTX 5070 Ti và RX 9070 XT khác ở hệ sinh thái, trình dựng và bản card bán lẻ. Cách thử trước khi mua.",
    verdict: "Dung lượng 16 GB không phân thắng bại ở cặp này. Hãy loại card không chạy được phần mềm bắt buộc trước, rồi so thời gian làm việc hoặc chất lượng chơi game trên hai bản bán lẻ còn lại.",
    chooseFirst: "Chọn RTX 5070 Ti nếu plugin, trình dựng hoặc môi trường AI bạn dùng chỉ hỗ trợ CUDA/OptiX. Nếu GPU dành cho công việc, đo thời gian xuất đúng dự án và tính xem một lần tiết kiệm được bao nhiêu phút.",
    chooseSecond: "Chọn RX 9070 XT nếu tác vụ chủ yếu là game hoặc bạn đã xác nhận quy trình AMD chạy đầy đủ. ROCm có ma trận theo GPU, hệ điều hành và phiên bản thư viện; không nên suy ra mọi môi trường AI đều tương đương chỉ vì card cũng có 16 GB.",
    checks: [
      "Với máy làm việc, thử cả tính năng phải dùng, ví dụ một plugin hoặc bước xuất cuối, không chỉ kiểm ứng dụng mở được.",
      "Hai hãng cùng nêu mốc nguồn 750 W cho cấu hình tham chiếu, không có nghĩa đầu cấp hay yêu cầu nguồn của mọi bản card giống nhau. Đối chiếu chính xác mã MSI, ASUS, Gigabyte hoặc hãng khác.",
    ],
    sources: [rtx5070Family, rx9070xt, rocm],
  },
  {
    slug: "rtx-5070-ti-16gb-vs-rtx-5080-16gb",
    gpuSlugs: ["rtx-5070-ti-16gb", "rtx-5080-16gb"],
    title: "RTX 5070 Ti 16GB vs RTX 5080 16GB: 4K có đáng nâng?",
    description: "Cả RTX 5070 Ti và RTX 5080 đều có 16 GB GDDR7. So mục tiêu 4K, thời gian render và chi phí nguồn thay vì nhìn tên card.",
    verdict: "RTX 5080 không mở rộng trần VRAM so với RTX 5070 Ti: cả hai có 16 GB GDDR7. Giá trị của bản nâng nằm ở mức cải thiện tốc độ bạn đo được, không phải khả năng nhét thêm một mô hình vượt 16 GB.",
    chooseFirst: "Chọn 5070 Ti nếu nó đã giữ được mức khung hình bạn cần, hoặc nếu chỉ cần 16 GB cho mô hình và thời gian xử lý chưa phải điểm nghẽn. Card tham chiếu ở 300 W, nguồn hệ thống 750 W.",
    chooseSecond: "Chọn 5080 nếu thường chơi 4K ở mức làm GPU nghẽn hoặc render lặp lại nhiều và thử nghiệm cho thấy tiết kiệm thời gian đáng kể. NVIDIA công bố 360 W cho card tham chiếu, kèm mốc nguồn 850 W, nên tính cả việc đổi nguồn và tản khí.",
    checks: [
      "Chọn một mức FPS mục tiêu và kiểm lúc cảnh nặng nhất. Nếu đang nghẽn CPU, đổi GPU có thể không giải quyết chỗ tụt khung hình.",
      "Đối với công việc, ghi số phút tiết kiệm mỗi lần render và tần suất dùng; cân con số đó trước khi trả thêm cho RTX 5080.",
    ],
    sources: [rtx5070Family, rtx5080],
  },
  {
    slug: "rtx-5080-16gb-vs-rtx-5090-32gb",
    gpuSlugs: ["rtx-5080-16gb", "rtx-5090-32gb"],
    title: "RTX 5080 16GB vs RTX 5090 32GB: khi nào cần 32 GB?",
    description: "So RTX 5080 và RTX 5090 cho cảnh 3D, mô hình local hay game 4K. Kiểm tra giới hạn VRAM, nguồn, vỏ và chi phí vận hành.",
    verdict: "Bước nhảy quan trọng nhất là từ 16 lên 32 GB GDDR7. Nếu cảnh dựng hoặc mô hình không vừa 16 GB, RTX 5090 có thể thay đổi cách bạn làm việc. Nếu 16 GB đã đủ, nâng cấp chỉ đáng khi tốc độ đo được đáp ứng một mục tiêu cụ thể.",
    chooseFirst: "Chọn 5080 nếu dự án đã vừa VRAM và chủ yếu cần cấu hình gọn hơn. NVIDIA công bố mốc 360 W cho GPU và nguồn 850 W cho hệ thống tham chiếu.",
    chooseSecond: "Chọn 5090 nếu đã đo được nhu cầu bộ nhớ vượt 16 GB và nằm trong 32 GB, hoặc công việc tăng tốc rõ trong thử nghiệm. Mốc tham chiếu là 575 W và PSU 1.000 W; cần tính kích thước, đường cấp nguồn và luồng khí khi chạy dài.",
    checks: [
      "Đo VRAM cao nhất ở lúc tải mô hình, cuối một phiên LLM dài hoặc ở cảnh dựng nặng nhất. Đừng chỉ xem mức lúc khởi động.",
      "Ước tính chi phí đổi nguồn và vỏ; so bản GPU thực tế, không lấy kích thước Founders Edition áp cho mọi SKU.",
    ],
    sources: [rtx5080, rtx5090],
  },
  {
    slug: "arc-b580-12gb-vs-rtx-5060-8gb",
    gpuSlugs: ["arc-b580-12gb", "rtx-5060-8gb"],
    title: "Intel Arc B580 12GB vs RTX 5060 8GB: nâng máy cũ chọn gì?",
    description: "Arc B580 có 12 GB, RTX 5060 có 8 GB và hỗ trợ CUDA. Cách kiểm Resizable BAR, nguồn và tương thích game hoặc phần mềm.",
    verdict: "Arc B580 đáng cân nhắc khi 12 GB có ích và hệ máy hỗ trợ Resizable BAR. RTX 5060 hợp hơn nếu công việc cần CUDA hoặc nếu hệ thống cũ không đáp ứng được điều kiện chạy Arc tối ưu.",
    chooseFirst: "Chọn B580 nếu mainboard, CPU và BIOS hỗ trợ Resizable BAR, và game/phần mềm bạn dùng đã được thử với driver Intel. Intel công bố 190 W cho mỗi card tham chiếu; đừng suy ra bản SPARKLE hay hãng khác có cùng đầu cắm và kích thước.",
    chooseSecond: "Chọn RTX 5060 nếu đang phụ thuộc phần mềm tối ưu cho CUDA hoặc 8 GB đã đủ cho thiết lập chơi game. Mức điện tham chiếu là 145 W. VRAM lớn hơn của B580 không thay được một backend bắt buộc, và CUDA cũng không thay được VRAM thiếu.",
    checks: [
      "Kiểm BIOS và xác nhận Resizable BAR đã bật ở chính máy bạn. Intel khuyến nghị bật tính năng này để đạt hiệu năng tối ưu trên Arc B-Series.",
      "Thử đúng tựa game và API thường dùng, kể cả game cũ. So bản bán rời và bảo hành; nếu chỉ có một báo giá B580 thì chưa đủ kết luận mặt bằng thị trường.",
    ],
    sources: [
      { name: "Intel · thông số Arc B580", url: "https://www.intel.com/content/www/us/en/products/sku/241598/intel-arc-b580-graphics/specifications.html" },
      { name: "Intel · hướng dẫn Resizable BAR", url: "https://www.intel.com/content/www/us/en/support/articles/000091128/processors.html" },
      rtx5060Family,
    ],
  },
  {
    slug: "rtx-3090-24gb-vs-rtx-5090-32gb",
    gpuSlugs: ["rtx-3090-24gb", "rtx-5090-32gb"],
    title: "RTX 3090 24GB vs RTX 5090 32GB: chọn card chạy AI local",
    description: "Khi nào RTX 3090 24GB vẫn đủ, khi nào cần RTX 5090 32GB? Ước tính VRAM theo context, kiểm tra card cũ và tính chi phí nguồn.",
    verdict: "Đừng chọn giữa 3090 và 5090 chỉ theo năm ra mắt. Đầu tiên chạy hoặc ước tính với đúng mô hình, mức lượng tử, ngữ cảnh và số yêu cầu đồng thời. Nếu tác vụ đã vừa 24 GB thì tốc độ, tình trạng card và tổng chi phí mới quyết định.",
    chooseFirst: "Chọn RTX 3090 24GB nếu tác vụ còn dư VRAM và tốc độ đủ dùng. Với card cũ, xin kiểm lỗi VRAM, tình trạng quạt, nhiệt khi chạy tải kéo dài và điều kiện đổi trả. NVIDIA công bố 350 W cho RTX 3090 Founders Edition, không phải 450 W của 3090 Ti.",
    chooseSecond: "Chọn RTX 5090 32GB nếu thêm 8 GB giúp tác vụ ở trọn trên GPU, hoặc nếu đo được tốc độ cao hơn đủ để bù chi phí. Kiểm runtime và driver hỗ trợ Blackwell, rồi đối chiếu mốc nguồn 1.000 W và không gian lắp.",
    checks: [
      "Đo riêng thời gian xử lý prompt và tốc độ sinh token trên cùng tệp mô hình. Giữ nguyên context và kiểm một card có phải chuyển bớt lớp qua RAM hay không.",
      "Không lấy giá hàng mới của 5090 chia cho giá 3090 cũ để kết luận chênh hiệu năng. So thời hạn bảo hành, công suất thực khi chạy và tình trạng trước khi tính tổng chi phí.",
    ],
    sources: [
      { name: "NVIDIA · thông số RTX 3090 và 3090 Ti", url: "https://www.nvidia.com/en-us/geforce/graphics-cards/30-series/rtx-3090-3090ti/" },
      rtx5090,
    ],
  },
  {
    slug: "rtx-4060-ti-16gb-vs-rtx-5060-ti-16gb",
    gpuSlugs: ["rtx-4060-ti-16gb", "rtx-5060-ti-16gb"],
    title: "RTX 4060 Ti 16GB vs RTX 5060 Ti 16GB: đáng nâng đời không?",
    description: "Cùng 16 GB nhưng RTX 4060 Ti dùng GDDR6 và RTX 5060 Ti dùng GDDR7. Cách cân nâng đời, thời gian render và tính năng game.",
    verdict: "Nếu đang sở hữu RTX 4060 Ti 16GB, nâng lên RTX 5060 Ti 16GB không sửa được lỗi thiếu VRAM. Lý do hợp lý là giảm thời gian xử lý đã đo được hoặc dùng tính năng thế hệ mới trong đúng game hỗ trợ.",
    chooseFirst: "Giữ 4060 Ti nếu dự án đã vừa 16 GB và đáp ứng tốc độ cần thiết. Nếu định mua lại card, cân nhắc chỉ khi giá thực trả, bảo hành còn lại và tình trạng đủ tốt so với một bản 5060 Ti 16GB.",
    chooseSecond: "Chọn 5060 Ti nếu mua mới và thử nghiệm trên dự án hoặc game cho thấy khác biệt hữu ích. Bản mới dùng GDDR7 thay cho GDDR6. Nếu quan tâm Multi Frame Generation, kiểm cụ thể game có hỗ trợ và thử độ trễ, đừng chỉ so số FPS hiển thị.",
    checks: [
      "Đặt cùng thiết lập hình ảnh, cùng chế độ tái tạo độ phân giải và tắt tạo khung hình khi đo hiệu năng gốc. Sau đó thử riêng tính năng mới nếu game hỗ trợ.",
      "Với card đang dùng, lấy chi phí mua 5060 Ti trừ khoản thực tế thu lại từ 4060 Ti. Chỉ nâng nếu lợi ích đo được đáng với phần tiền phải bù.",
    ],
    sources: [
      { name: "NVIDIA · thông số RTX 4060 Ti", url: "https://www.nvidia.com/en-us/geforce/graphics-cards/40-series/rtx-4060-4060ti/" },
      rtx5060Family,
    ],
  },
] as const satisfies readonly GpuMatchupGuide[];
