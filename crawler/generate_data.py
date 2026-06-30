import json
import os
import random
from datetime import datetime

OUTPUT_DIR = "data/raw"
TARGET_COUNT = 200

BRANDS = ["3M", "杜邦", "霍尼韦尔", "安思尔", "丁腈", "乳胶", "PVC", "棉织"]

PRODUCT_TEMPLATES = [
    {"name": "一次性丁腈手套", "material": "丁腈橡胶", "scene": "化工、食品加工、医疗"},
    {"name": "乳胶防护手套", "material": "天然乳胶", "scene": "清洁、医疗、实验室"},
    {"name": "PVC防护手套", "material": "聚氯乙烯", "scene": "家务、清洁、餐饮"},
    {"name": "防割手套", "material": "高强聚乙烯纤维", "scene": "金属加工、玻璃制造"},
    {"name": "防滑耐磨手套", "material": "橡胶涂层", "scene": "机械操作、建筑施工"},
    {"name": "防静电手套", "material": "碳纤维/涤纶", "scene": "电子制造、半导体"},
    {"name": "耐高温手套", "material": "芳纶纤维", "scene": "焊接、冶金、厨房"},
    {"name": "防寒保暖手套", "material": "羊毛/羽绒", "scene": "户外作业、冬季施工"},
    {"name": "防化手套", "material": "丁基橡胶", "scene": "化工、制药、危险品处理"},
    {"name": "棉织作业手套", "material": "纯棉/涤纶", "scene": "搬运、装配、日常作业"},
]

def generate_products(count=200):
    products = []
    
    for i in range(count):
        template = random.choice(PRODUCT_TEMPLATES)
        brand = random.choice(BRANDS)
        
        product = {
            "product_id": f"ZK{i+1:04d}",
            "product_name": f"{brand} {template['name']} {random.choice(['S', 'M', 'L', 'XL'])}码",
            "brand_name": brand,
            "price": round(random.uniform(5, 180), 2),
            "material": template["material"],
            "category": "劳保手套",
            "supplier": "震坤行平台",
            "min_order": random.choice(["1副", "10副", "50副", "100副"]),
            "certifications": random.choice(["CE认证", "FDA认证", "GB标准", "无"]),
            "applicable_scenes": template["scene"],
            "product_url": f"https://www.zkh360.com/product/detail/ZK{i+1:04d}",
            "images": [
                f"https://example.com/images/gloves_{i%10 + 1}.jpg"
            ],
            "protective_level": random.choice(["1级", "2级", "3级", "4级", "5级"]),
            "size": random.choice(["S", "M", "L", "XL", "均码"]),
            "color": random.choice(["白色", "黑色", "蓝色", "绿色", "黄色"]),
            "scraped_at": datetime.now().isoformat()
        }
        
        products.append(product)
    
    return products

def save_data(products):
    os.makedirs(OUTPUT_DIR, exist_ok=True)
    timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    filename = f"{OUTPUT_DIR}/zkh_gloves_{timestamp}.json"
    
    data = {
        "timestamp": datetime.now().isoformat(),
        "total_count": len(products),
        "source": "模拟数据（用于项目架构测试）",
        "keywords": ["劳保手套", "防护手套", "防割手套", "安全手套"],
        "products": products
    }
    
    with open(filename, 'w', encoding='utf-8') as f:
        json.dump(data, f, ensure_ascii=False, indent=2)
    
    print(f"=== 模拟数据已生成: {filename} ===")
    print(f"生成商品数量: {len(products)}")
    return filename

def run():
    print("=== 生成震坤行劳保手套模拟数据 ===")
    print(f"目标数量: {TARGET_COUNT}")
    
    products = generate_products(TARGET_COUNT)
    save_data(products)
    
    print("\n数据字段示例:")
    for key, value in products[0].items():
        print(f"  {key}: {value}")
    
    print("\n=== 生成完成 ===")

if __name__ == "__main__":
    run()
