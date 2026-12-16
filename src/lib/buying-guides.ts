type Source = { label: string; href: string };

export type BuyingGuide = {
  useTitle: string;
  use: string;
  fitTitle: string;
  fit: string;
  sources: readonly Source[];
  alternatives: readonly { slug: string; label: string }[];
  /** Two known part codes, looked up in the same catalog as the board comparison. */
  boardCodes?: readonly [string, string];
};

export const guidesVerifiedOn = "2026-12-16";

const nvidia50 = { label: "NVIDIA · thông số RTX 5090", href: "https://www.nvidia.com/en-us/geforce/graphics-cards/50-series/rtx-5090/#specs" };
const nvidia70 = { label: "NVIDIA · thông số RTX 5070 và 5070 Ti", href: "https://www.nvidia.com/en-us/geforce/graphics-cards/50-series/rtx-5070-family/#specs" };
const nvidia60 = { label: "NVIDIA · thông số RTX 5060 và 5060 Ti", href: "https://www.nvidia.com/en-us/geforce/graphics-cards/50-series/rtx-5060-family/#specs" };
const rtx5070 = { slug: "rtx-5070-12gb", label: "RTX 5070 12GB" };
const rtx5070ti = { slug: "rtx-5070-ti-16gb", label: "RTX 5070 Ti 16GB" };
const rtx5060 = { slug: "rtx-5060-8gb", label: "RTX 5060 8GB" };
const rtx5060ti8 = { slug: "rtx-5060-ti-8gb", label: "RTX 5060 Ti 8GB" };
const rtx5060ti16 = { slug: "rtx-5060-ti-16gb", label: "RTX 5060 Ti 16GB" };
const rx9070xt = { slug: "radeon-rx-9070-xt-16gb", label: "RX 9070 XT 16GB" };
const arcB580 = { slug: "arc-b580-12gb", label: "Arc B580 12GB" };

export const buyingGuides: Readonly<Partial<Record<string, BuyingGuide>>> = {
  "rtx-5090-32gb": {
    useTitle: "Khi nào 32 GB đáng tiền?",
    use: "Nếu mô hình local, KV cache cho ngữ cảnh dài hoặc cảnh render của bạn không vừa card 16 GB, 32 GB có thể tránh phải chuyển bớt dữ liệu qua RAM hệ thống. Hãy đo nhu cầu bộ nhớ của đúng tác vụ trước; nếu 16 GB đã đủ, đừng trả thêm chỉ để sở hữu nhiều VRAM hơn.",
    fitTitle: "Đừng chỉ đo chiều dài card",
    fit: "NVIDIA công bố mức điện của card tham chiếu 575 W và nguồn hệ thống 1.000 W. Với một mẫu bán lẻ, kiểm lại nguồn và dây được hãng card chấp thuận; đo cả từ đầu cắm nguồn đến nắp hông. Chừa đường thoát khí nếu bạn thường render hay chạy mô hình nhiều giờ.",
    sources: [nvidia50],
    alternatives: [rtx5070ti],
    boardCodes: ["G5090-32V3C", "GV-N5090WF3OC-32GD"],
  },
  "radeon-rx-9070-xt-16gb": {
    useTitle: "Có cần CUDA cho việc của bạn không?",
    use: "Nếu chủ yếu chơi game, hãy đối chiếu benchmark ở độ phân giải và chế độ ray tracing bạn thật sự dùng. Với AI trên máy, đừng mua chỉ vì có 16 GB: kiểm tra hệ điều hành, ứng dụng và phiên bản ROCm của đúng GPU. Nếu quy trình chỉ có bản CUDA, ưu tiên so với một card NVIDIA.",
    fitTitle: "Cùng GPU, bộ nguồn đề xuất có thể khác",
    fit: "AMD nêu mốc tham chiếu 304 W và đề xuất PSU tối thiểu 750 W. Bản ASUS PRIME OC cũng đề xuất 750 W, còn Gigabyte GAMING OC đề xuất 850 W; cả hai dùng ba đầu 8-pin. Đối chiếu nguồn của đúng mã card, không dùng con số chung để suy ra mẫu nào cũng lắp được.",
    sources: [
      { label: "AMD · thông số RX 9070 XT", href: "https://www.amd.com/en/products/graphics/desktops/radeon/9000-series/amd-radeon-rx-9070xt.html" },
      { label: "AMD · ma trận tương thích ROCm", href: "https://rocm.docs.amd.com/projects/radeon-ryzen/en/latest/docs/compatibility.html" },
      { label: "ASUS · PRIME OC", href: "https://www.asus.com/motherboards-components/graphics-cards/prime/prime-rx9070xt-o16g/techspec/" },
      { label: "Gigabyte · GAMING OC", href: "https://www.gigabyte.com/Graphics-Card/GV-R9070XTGAMING-OC-16GD/sp" },
    ],
    alternatives: [rtx5070, rtx5070ti],
    boardCodes: ["PRIME-RX9070XT-O16G", "GV-R9070XTGAMING OC-16GD"],
  },
  "rtx-5060-8gb": {
    useTitle: "Chọn theo thiết lập game, không chỉ tên GPU",
    use: "Nếu nhắm 1080p, xem mức dùng VRAM ở đúng game và thiết lập texture định chơi. Khi chạm giới hạn 8 GB, thử giảm texture trước khi kết luận thiếu hiệu năng tính toán. Nếu muốn nâng độ phân giải hoặc chạy AI, so cả dung lượng lẫn giá của lựa chọn 12 GB hoặc 16 GB.",
    fitTitle: "Hợp nâng cấp máy nhỏ nếu vừa vỏ và nguồn",
    fit: "NVIDIA công bố 145 W cho card và 550 W cho hệ thống tham chiếu. Khi thay card cho máy lắp sẵn, kiểm tra nguồn có đầu cấp phù hợp và quạt card không bị chặn. Tên VENTUS 2X OC và VENTUS 2X OC V1 gần giống nhau; đối chiếu mã hãng trên báo giá trước khi so bảo hành.",
    sources: [
      nvidia60,
      { label: "MSI · VENTUS 2X OC V1", href: "https://www.msi.com/Graphics-Card/GeForce-RTX-5060-8G-VENTUS-2X-OC-V1/Specification" },
    ],
    alternatives: [arcB580, rtx5060ti8],
    boardCodes: ["G5060-8V2C", "GV-N5060WF2OC-8GD"],
  },
  "rtx-5060-ti-8gb": {
    useTitle: "So đúng bản 8 GB với 16 GB",
    use: "Hai bản cùng dùng GPU RTX 5060 Ti nhưng khác dung lượng bộ nhớ. Chọn bản 8 GB khi tác vụ cần làm đã vừa bộ nhớ và mức tiết kiệm so với bản 16 GB đáng kể. Nếu gặp lỗi thiếu VRAM khi render hoặc chạy AI, tăng xung bản 8 GB không thay được dung lượng còn thiếu.",
    fitTitle: "Ưu tiên bản card vừa vỏ trước khi so bản OC",
    fit: "Mốc tham chiếu NVIDIA cho RTX 5060 Ti là 180 W và nguồn hệ thống 600 W. Nếu dùng thùng nhỏ, kiểm cả dày lẫn chiều dài; khay ổ đĩa hoặc két nước phía trước có thể làm giảm chỗ trống so với thông số vỏ.",
    sources: [nvidia60],
    alternatives: [rtx5060, rtx5060ti16],
    boardCodes: ["G506T-8V2CP", "GV-N506TWF2OC-8GD"],
  },
  "rtx-5060-ti-16gb": {
    useTitle: "16 GB để chứa mô hình, không phải cam kết tốc độ",
    use: "Nếu chọn giữa 5060 Ti 16 GB và 5070 12 GB để chạy mô hình local, tính dung lượng của đúng bản lượng tử hóa, ngữ cảnh và KV cache trước. Bản 16 GB có thể chứa tác vụ mà 12 GB không vừa. Khi cả hai đều chứa được, hãy dùng benchmark của đúng phần mềm để so tốc độ.",
    fitTitle: "Đo phần trống dưới card nếu dùng máy nhỏ",
    fit: "Mốc NVIDIA là 180 W cho card và 600 W cho hệ thống tham chiếu. Giữa các bản 16 GB, một bản ngắn hơn có thể giúp chừa chỗ cho két nước phía trước, nhưng vẫn cần khoảng trống dưới quạt. Tìm đúng bản WINDFORCE MAX OC 16 GB khi so với MSI VENTUS 2X OC PLUS.",
    sources: [nvidia60, nvidia70],
    alternatives: [rtx5060ti8, rtx5070],
    boardCodes: ["G506T-16V2CP", "GV-N506TWF2MAX OC-16GD"],
  },
  "rtx-5070-12gb": {
    useTitle: "Cân nhắc giữa tốc độ và chỗ cho mô hình",
    use: "Nếu mua cho game 1440p, hãy so FPS ở thiết lập bạn dùng. Nếu mục tiêu là chạy AI, 12 GB không phải lúc nào cũng thay được một card 16 GB: tác vụ không vừa bộ nhớ có thể phải giảm ngữ cảnh hoặc chuyển một phần sang RAM. Với tác vụ cần 16 GB, xem 5060 Ti 16 GB và 5070 Ti trước.",
    fitTitle: "Một bản ngắn hơn, bản kia hẹp hơn",
    fit: "NVIDIA công bố 250 W và nguồn tham chiếu 650 W. Hai bản OC bên dưới có xung công bố bằng nhau; với vỏ nhỏ, số đo và hướng đi dây nguồn hữu ích hơn tên SFF. Kiểm cả chiều dài thực tế sau khi lắp quạt trước và chiều rộng tới nắp hông.",
    sources: [nvidia70],
    alternatives: [rtx5060ti16, rtx5070ti, rx9070xt],
    boardCodes: ["G5070-12V2C", "GV-N5070WF3OC-12GD"],
  },
  "rtx-5070-ti-16gb": {
    useTitle: "So tổng chi phí với card 16 GB khác",
    use: "Nếu 16 GB là yêu cầu tối thiểu và bạn dùng phần mềm cần CUDA, hãy so RTX 5070 Ti với RTX 5060 Ti 16 GB theo thời gian render hoặc tốc độ xử lý thực tế. Với game và không cần CUDA, so thêm RX 9070 XT theo cùng thiết lập và cộng cả chi phí đổi nguồn, nếu có.",
    fitTitle: "Kiểm khả năng cấp nguồn khi nâng từ RTX 5070",
    fit: "NVIDIA công bố 300 W và nguồn tham chiếu 750 W cho 5070 Ti, so với 250 W và 650 W cho 5070. Đừng giả định giữ được bộ nguồn cũ: kiểm cấu hình CPU, dây nguồn theo khuyến nghị của hãng và luồng khí khi chạy tải dài.",
    sources: [nvidia70],
    alternatives: [rtx5070, rtx5060ti16, rx9070xt],
    boardCodes: ["G507T-16V3C", "GV-N507TWF3OC-16GD"],
  },
  "arc-b580-12gb": {
    useTitle: "Kiểm tra Resizable BAR trước khi mua",
    use: "Intel yêu cầu bật Resizable BAR (hoặc Smart Access Memory) để đạt hiệu năng tối ưu với Arc B-Series. Nếu nâng cấp máy cũ, kiểm tra BIOS, mainboard và CPU trước. Với AI, 12 GB GDDR6 chỉ nói về dung lượng; hãy xác nhận phần mềm hỗ trợ Intel Arc trước khi đối chiếu với card NVIDIA.",
    fitTitle: "Xác nhận đúng bản SPARKLE và kiểm tra nguồn",
    fit: "Intel công bố B580 có mức điện board 190 W và PSU 600 W cho cấu hình tham chiếu. Tin bán TWINSTAR và TITAN không nên gộp chỉ vì cùng hãng và cùng 12 GB. Hãy yêu cầu mã sản phẩm, kích thước và điều kiện bảo hành của đúng bản trước khi mua.",
    sources: [
      { label: "Intel · thông số Arc B580", href: "https://www.intel.com/content/www/us/en/products/sku/241598/intel-arc-b580-graphics/specifications.html" },
      { label: "Intel · hướng dẫn Resizable BAR", href: "https://www.intel.com/content/www/us/en/support/articles/000091128/processors.html" },
    ],
    alternatives: [rtx5060, rtx5060ti16],
  },
};
