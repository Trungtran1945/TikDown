import { Link } from "react-router-dom";
import { ShieldCheck } from "lucide-react";

interface Section {
  heading: string;
  paragraphs: string[];
}

function LegalPage({ title, updated, intro, sections }: {
  title: string; updated: string; intro: string; sections: Section[];
}) {
  return (
    <div className="animate-fadeIn mx-auto max-w-3xl py-10">
      <h1 className="flex items-center gap-2 text-2xl font-extrabold text-slate-800 dark:text-slate-100">
        <ShieldCheck className="h-7 w-7 text-emerald-500" /> {title}
      </h1>
      <p className="mt-1 text-sm text-slate-400">Cập nhật lần cuối: {updated}</p>
      <p className="mt-4 leading-relaxed text-slate-600 dark:text-slate-300">{intro}</p>
      <div className="mt-6 space-y-6">
        {sections.map((s, i) => (
          <section key={s.heading} className="rounded-2xl bg-white p-6 shadow dark:bg-slate-800">
            <h2 className="font-bold text-slate-800 dark:text-slate-100">{i + 1}. {s.heading}</h2>
            {s.paragraphs.map((p, j) => (
              <p key={j} className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">{p}</p>
            ))}
          </section>
        ))}
      </div>
      <p className="mt-6 text-center text-sm text-slate-500 dark:text-slate-400">
        Còn thắc mắc? <Link to="/support" className="font-semibold text-emerald-600 hover:underline dark:text-emerald-400">Liên hệ quản trị viên</Link>
      </p>
    </div>
  );
}

export function TermsPage() {
  return (
    <LegalPage
      title="Điều khoản dịch vụ"
      updated="18/12/2026"
      intro="Chào mừng bạn đến với TikDou. Việc tạo tài khoản hoặc sử dụng dịch vụ đồng nghĩa với việc bạn chấp nhận các điều khoản dưới đây. Dịch vụ này là hạ tầng lưu trữ do người dùng tự vận hành trong bản clone; hãy đọc kỹ trước khi dùng cho mục đích thương mại."
      sections={[
        {
          heading: "Phạm vi dịch vụ",
          paragraphs: [
            "TikDou cung cấp công cụ sao lưu video và buổi livestream của các kênh mà người dùng chủ động thêm vào, cùng công cụ tải lẻ một video bằng liên kết. Dịch vụ không liên kết với Douyin, TikTok, ByteDance hay bất kỳ nền tảng nào khác; mọi nhãn hiệu thuộc sở hữu của chủ sở hữu hợp pháp.",
            "Việc sao lưu diễn ra trong không gian riêng của tài khoản bạn. Khi bạn bật đồng bộ tự động, hệ thống kiểm tra định kỳ các kênh đã thêm để ghi nhận nội dung mới.",
          ],
        },
        {
          heading: "Nội dung được phép",
          paragraphs: [
            "Bạn chỉ được sao lưu nội dung do chính bạn tạo ra hoặc nội dung mà bạn đã được chủ sở hữu cho phép lưu trữ. Bạn tự chịu trách nhiệm pháp lý về nội dung mình yêu cầu hệ thống xử lý, bao gồm quyền tác giả, quyền riêng tư và quy định của nền tảng nguồn.",
            "Nghiêm cấm sử dụng dịch vụ để vi phạm pháp luật, sao chép và tái phân phối trái phép, hoặc kinh doanh lại nội dung của người khác. Tài khoản bị phát hiện vi phạm có thể bị tạm ngưng hoặc chấm dứt mà không hoàn phí.",
          ],
        },
        {
          heading: "Tài khoản và bảo mật",
          paragraphs: [
            "Bạn chịu trách nhiệm giữ bí mật mật khẩu và mọi hoạt động phát sinh từ tài khoản của mình. Hãy thông báo cho quản trị viên ngay khi phát hiện truy cập trái phép.",
            "Tên đăng nhập chỉ gồm chữ, số và các ký tự . _ - (3–32 ký tự). Hệ thống có thể khóa tính năng nâng cấp đối với tài khoản tạo nhiều đơn hàng mà không hoàn tất thanh toán đúng hạn.",
          ],
        },
        {
          heading: "Gói dịch vụ và thanh toán",
          paragraphs: [
            "Khoản phí của các gói là phí hạ tầng kỹ thuật (lưu trữ, băng thông, vận hành máy chủ), tính theo số kênh và dung lượng — không phải phí mua hay cấp phép bản quyền nội dung. Gói quý và gói năm là trả trước trọn kỳ hạn; giá mỗi tháng như nhau ở cả ba kỳ hạn.",
            "Nếu bạn tự ngừng sử dụng giữa chừng, phần thời gian còn lại không được hoàn. Nếu dịch vụ ngừng hỗ trợ tính năng chính mà không do lỗi của bạn — kể cả khi nguyên nhân đến từ nền tảng nguồn — phần kỳ hạn không còn dùng được sẽ được hoàn theo tỉ lệ sau khi hỗ trợ bạn lấy lại dữ liệu đã lưu.",
          ],
        },
        {
          heading: "Giới hạn trách nhiệm",
          paragraphs: [
            "Dịch vụ phụ thuộc vào nền tảng nguồn và có thể gián đoạn khi nền tảng thay đổi chính sách hoặc chặn kỹ thuật. Chúng tôi không đảm bảo tính khả dụng tuyệt đối của dịch vụ và không chịu trách nhiệm cho thiệt hại gián tiếp phát sinh từ việc sử dụng.",
            "Khi dung lượng lưu trữ vượt hạn mức gói, hệ thống có thể ngừng ghi nhận nội dung mới cho đến khi bạn nâng cấp gói hoặc mua thêm dung lượng.",
          ],
        },
      ]}
    />
  );
}

export function PrivacyPage() {
  return (
    <LegalPage
      title="Chính sách bảo mật"
      updated="18/12/2026"
      intro="Chính sách này mô tả dữ liệu mà bản clone TikDou thu thập, cách sử dụng và quyền của bạn đối với dữ liệu đó. Khi triển khai thật, hãy bổ sung danh sách các đơn vị xử lý dữ liệu (nơi lưu trữ, ngân hàng thanh toán...) vào mục tương ứng."
      sections={[
        {
          heading: "Dữ liệu được thu thập",
          paragraphs: [
            "Thông tin tài khoản bạn cung cấp khi đăng ký: tên đăng nhập, họ và tên, email, số điện thoại, địa chỉ (các trường sau là tùy chọn). Mật khẩu được lưu dưới dạng băm một chiều, không lưu mật khẩu gốc.",
            "Dữ liệu sử dụng dịch vụ: danh sách kênh bạn thêm, siêu dữ liệu video và buổi live đã đồng bộ (tiêu đề, liên kết gốc, thời lượng), lịch sử đơn hàng và nội dung tin nhắn hỗ trợ.",
          ],
        },
        {
          heading: "Mục đích sử dụng",
          paragraphs: [
            "Dữ liệu chỉ được dùng để vận hành dịch vụ: xác thực tài khoản, đồng bộ kênh, tính hạn mức gói và dung lượng, xử lý đơn hàng và trả lời hỗ trợ. Chúng tôi không bán dữ liệu cá nhân của bạn.",
            "Công cụ tải lẻ bằng link không lưu bản sao video trên máy chủ; file được chuyển trực tiếp từ máy chủ nguồn qua máy chủ trung chuyển tới trình duyệt của bạn trong phiên tải.",
          ],
        },
        {
          heading: "Lưu trữ và bảo mật",
          paragraphs: [
            "Dữ liệu tài khoản và thư viện được lưu trong cơ sở dữ liệu của hệ thống (bản local: SQLite trong thư mục backend/data). Phiên đăng nhập dùng cookie HttpOnly và tự hết hạn sau 7 ngày.",
            "Mỗi tài khoản chỉ truy cập được dữ liệu của chính mình; trang quản trị dành riêng cho tài khoản có vai trò quản trị viên.",
          ],
        },
        {
          heading: "Quyền của bạn",
          paragraphs: [
            "Bạn có thể xem và sửa thông tin cá nhân tại trang Hồ sơ, xóa từng video/buổi live/kênh khỏi thư viện bất cứ lúc nào.",
            "Để xóa toàn bộ tài khoản và dữ liệu liên quan, hãy gửi yêu cầu qua trang Hỗ trợ; quản trị viên sẽ xử lý và xác nhận kết quả.",
          ],
        },
      ]}
    />
  );
}

export function DisclaimerPage() {
  return (
    <LegalPage
      title="Tuyên bố miễn trừ trách nhiệm"
      updated="18/12/2026"
      intro="Thông tin trên trang web này chỉ mang tính chất tham khảo và không khuyến khích tải xuống nội dung vi phạm bản quyền, bao gồm video hoặc livestream."
      sections={[
        {
          heading: "Mục đích sử dụng",
          paragraphs: [
            "Việc sử dụng dịch vụ chỉ dành cho mục đích cá nhân, áp dụng cho các nội dung bạn có quyền tải xuống và lưu trữ. Người dùng tự chịu trách nhiệm về tính hợp pháp của nội dung mình yêu cầu sưu tầm.",
          ],
        },
        {
          heading: "Không liên kết với nền tảng",
          paragraphs: [
            "Trang web không liên kết hoặc được chứng nhận bởi bất kỳ nền tảng truyền thông xã hội nào. Tất cả thương hiệu và biểu trưng thuộc về chủ sở hữu hợp pháp của chúng.",
          ],
        },
        {
          heading: "Tính khả dụng",
          paragraphs: [
            "Chúng tôi không đảm bảo tính khả dụng hoặc độ tin cậy tuyệt đối của dịch vụ và không chịu trách nhiệm cho bất kỳ thiệt hại nào phát sinh từ việc sử dụng trang web. Việc tiếp tục sử dụng đồng nghĩa với việc bạn đồng ý tuân thủ các quy định pháp luật hiện hành.",
          ],
        },
      ]}
    />
  );
}

export function CopyrightPage() {
  return (
    <LegalPage
      title="Báo vi phạm bản quyền"
      updated="18/12/2026"
      intro="TikDou tôn trọng quyền sở hữu trí tuệ của mọi cá nhân và tổ chức. Trang này hướng dẫn cách gửi yêu cầu xử lý nội dung nếu bạn cho rằng quyền của mình bị ảnh hưởng thông qua hệ thống tự sao lưu của người dùng."
      sections={[
        {
          heading: "Cách gửi yêu cầu",
          paragraphs: [
            "Hãy gửi tin nhắn qua trang Hỗ trợ (sau khi đăng nhập) hoặc liên hệ quản trị viên vận hành hệ thống, kèm các thông tin: liên kết cụ thể bị khiếu nại, bằng chứng quyền sở hữu đối với nội dung đó, thông tin liên hệ của bạn và tuyên bố rằng thông tin cung cấp là trung thực.",
            "Yêu cầu càng đầy đủ và chính xác, thời gian xử lý càng nhanh. Chúng tôi sẽ xem xét và phản hồi trong thời gian hợp lý.",
          ],
        },
        {
          heading: "Quy trình xử lý",
          paragraphs: [
            "Sau khi tiếp nhận yêu cầu hợp lệ, hệ thống có thể gỡ bỏ bản ghi liên quan khỏi thư viện của người dùng và tạm ngưng khả năng sao lưu kênh vi phạm. Chủ tài khoản liên quan có thể bị khóa tính năng nếu tiếp tục tái phạm.",
            "TikDou là hạ tầng lưu trữ do người dùng chủ động yêu cầu sao lưu: nội dung đã sao lưu vẫn thuộc bản quyền của chủ sở hữu hợp pháp, và người dùng yêu cầu sao lưu tự chịu trách nhiệm pháp lý về việc đó.",
          ],
        },
      ]}
    />
  );
}
